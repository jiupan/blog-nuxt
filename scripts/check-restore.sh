#!/usr/bin/env bash
# Only the disposable GitHub Actions PostgreSQL service may be used here.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${DATABASE_URL:-}" == postgresql://postgres:ci-only@127.0.0.1:5432/blog_ci ]]
db="${CI_POSTGRES_ID:?}"
[[ "$db" =~ ^[a-f0-9]{12,64}$ ]]
pg() { docker exec -i "$db" "$@"; }
docker build -t blog-ci:restore .
archives=$(mktemp -d)
backup() {
  docker run --rm --network host --user "$(id -u):$(id -g)" \
    -v "$archives:/var/backups/blog" -e DATABASE_URL -e BACKUP_KEEP=2 \
    -e BACKUP_MIN_FREE_MB="${1:-64}" blog-ci:restore node scripts/deploy-backup.mjs
}
# An ordinary release has no pending migration and needs no disk for an archive.
backup
[[ -z "$(ls -A "$archives")" ]]
# Exercise an installation that already recorded the original 33 migrations.
pg createdb -U postgres blog_upgrade
(
  export DATABASE_URL="${DATABASE_URL%/*}/blog_upgrade"
  old=$(mktemp -d)
  mkdir "$old/migrations"
  cp prisma/schema.prisma "$old/"
  cp prisma/migrations/migration_lock.toml "$old/migrations/"
  for migration in prisma/migrations/[0-9]*; do
    name=${migration##*/}
    if [[ "$name" > 20260627183137_core_baseline && "$name" < 20261227000000_knowledge_file_visibility ]]; then
      cp -R "$migration" "$old/migrations/"
    fi
  done
  pg psql -X -v ON_ERROR_STOP=1 -U postgres -d blog_upgrade < prisma/migrations/20260627183137_core_baseline/migration.sql
  npx prisma migrate resolve --schema "$old/schema.prisma" --applied 20260627183138_init
  npx prisma migrate deploy --schema "$old/schema.prisma"
  pg psql -X -v ON_ERROR_STOP=1 -U postgres -d blog_upgrade <<'SQL'
INSERT INTO "User" ("username","passwordHash","updatedAt") VALUES ('previous-user','dummy',now());
INSERT INTO "Post" ("title","slug","content","viewCount","publishedAt","updatedAt","status") VALUES ('存量文章','旧地址','原始 Markdown',98765,'2025-12-31 16:01:00',now(),'PUBLISHED');
INSERT INTO "Comment" ("postId","body","authorKind","guestTokenHash","requestId","requestFingerprint","authorName","updatedAt") SELECT id,'存量评论','GUEST','fake-token','request','fingerprint','测试用户',now() FROM "Post" WHERE slug='旧地址';
INSERT INTO "Resume" ("userId","title","content","updatedAt") SELECT id,'已保存简历','{"basic":{"name":"测试"}}',now() FROM "User" WHERE username='previous-user';
INSERT INTO "KnowledgeFile" ("name","originalName","storedName","mimeType","extension","size","fileHash","updatedAt") VALUES ('old','old','old','text/plain','txt',28,'abc',now());
INSERT INTO "KnowledgeDocument" ("postId","sourceHash","enabled","status","updatedAt") SELECT id,'old-source',false,'DISABLED',now() FROM "Post" WHERE slug='旧地址';
INSERT INTO "AiUsageLog" ("feature","status","ip","userAgent") VALUES ('ask-blog','SUCCESS','192.0.2.23','fixture');
SQL
  fingerprint() {
    pg psql -XAt -v ON_ERROR_STOP=1 -U postgres -d "${1:-blog_upgrade}" <<'SQL'
SELECT format('SELECT %L, count(*), md5(string_agg((to_jsonb(r) - ''readerVisible'')::text, '','' ORDER BY to_jsonb(r)::text)) FROM %I r;',tablename,tablename)
FROM pg_tables WHERE schemaname='public' AND tablename NOT IN ('PostSlug','_prisma_migrations') ORDER BY tablename
\gexec
SQL
  }
  before=$(fingerprint)
  backup
  backup
  backup
  dumps=("$archives"/blog-*.dump)
  [[ "${#dumps[@]}" == 2 ]]
  hashes=$(sha256sum "$archives"/*)
  if backup 1048576; then exit 1; fi
  [[ "$hashes" == "$(sha256sum "$archives"/*)" ]]
  latest="${dumps[1]}"
  digest="${latest##*-}"
  echo "${digest%.dump}  $latest" | sha256sum -c -
  pg createdb -U postgres blog_before_upgrade
  pg pg_restore --exit-on-error -U postgres -d blog_before_upgrade < "$latest"
  [[ "$before" == "$(fingerprint blog_before_upgrade)" ]]
  npx prisma migrate deploy
  after=$(fingerprint)
  [[ -n "$before" && "$before" == "$after" ]]
  pg psql -X -v ON_ERROR_STOP=1 -U postgres -d blog_upgrade <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "PostSlug" WHERE slug='旧地址') OR
     NOT EXISTS (SELECT 1 FROM "KnowledgeFile" WHERE "readerVisible" AND name='old') THEN
    RAISE EXCEPTION 'Existing URL or file visibility lost';
  END IF;
END $$;
SQL
)

pg createdb -U postgres blog_restore
pg pg_dump -U postgres -Fc blog_ci | pg pg_restore --exit-on-error -U postgres -d blog_restore
snapshot() {
  pg psql -XAt -v ON_ERROR_STOP=1 -U postgres -d "$1" <<'SQL'
SELECT row_to_json(p) FROM "Post" p ORDER BY id;
SELECT row_to_json(s) FROM "PostSlug" s ORDER BY slug;
SELECT row_to_json(u) FROM "User" u ORDER BY id;
SELECT row_to_json(t) FROM "PostTag" t ORDER BY "postId", "tagId";
SQL
}
original=$(snapshot blog_ci)
restored=$(snapshot blog_restore)
[[ -n "$original" && "$original" == "$restored" ]]
pg psql -X -v ON_ERROR_STOP=1 -U postgres -d blog_restore <<'SQL'
DO $$
DECLARE article_id int;
BEGIN
  SELECT id INTO STRICT article_id FROM "Post" WHERE slug='hello-nuxt-blog';
  UPDATE "Post" SET slug='中间地址' WHERE id=article_id;
  UPDATE "Post" SET slug='current' WHERE id=article_id;
  IF (SELECT count(*) FROM "PostSlug" WHERE "postId"=article_id) <> 3 THEN
    RAISE EXCEPTION 'Missing restored aliases';
  END IF;
  BEGIN
    INSERT INTO "Post" ("title",slug,"content","updatedAt") VALUES ('duplicate','中间地址','x',now());
    RAISE EXCEPTION 'Duplicate historical slug accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END $$;
SQL

name=blog-ci-restore
trap 'docker rm -f "$name" >/dev/null || true' EXIT
docker run -d --name "$name" --network host \
  -e DATABASE_URL=postgresql://postgres:ci-only@127.0.0.1:5432/blog_restore \
  -e NUXT_SESSION_PASSWORD="$(openssl rand -hex 32)" -e NUXT_KNOWLEDGE_WORKER_ENABLED=false \
  -e NITRO_HOST=127.0.0.1 -e NITRO_PORT=49085 blog-ci:restore
base=http://127.0.0.1:49085
curl --retry 15 --retry-delay 2 --retry-connrefused -fsS "$base/api/health"
[[ "$(curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' "$base/hello-nuxt-blog.html")" == "301 $base/current.html" ]]
curl -fsS "$base/current.html" -o /dev/null
