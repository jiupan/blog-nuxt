#!/bin/bash
set -e

cd "$(dirname "$0")"

if command -v flock >/dev/null; then
  exec 9<.
  flock -n 9 || { echo "ERROR: 已有部署在运行。" >&2; exit 1; }
fi

if [ ! -f .env ]; then
  echo "ERROR: /opt/blog-nuxt/.env 不存在，请先创建生产环境配置。"
  exit 1
fi

set -a
. ./.env
set +a

required_vars="APP_IMAGE POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD DATABASE_URL NUXT_SESSION_PASSWORD ADMIN_USERNAME ADMIN_PASSWORD SITE_URL SITE_NAME"
for var_name in $required_vars; do
  if [ -z "${!var_name}" ]; then
    echo "ERROR: .env 缺少 $var_name"
    exit 1
  fi
done

case "$DATABASE_URL" in
  *"@localhost:"*|*"@127.0.0.1:"*)
    echo "ERROR: Docker 生产环境 DATABASE_URL 不能指向 localhost，请改为 postgres 服务名。"
    echo "示例: postgresql://$POSTGRES_USER:***@postgres:5432/$POSTGRES_DB?schema=public"
    exit 1
    ;;
esac

# Keep registry ports and remove only an image tag or digest.
image_repository="${APP_IMAGE%@*}"
if [[ "${image_repository##*/}" == *:* ]]; then image_repository="${image_repository%:*}"; fi
rollback_image="${image_repository}:rollback"

if [[ "${1:-}" == --rollback ]]; then
  visibility=$(docker image inspect --format '{{ index .Config.Labels "cn.ittx.blog.file-visibility" }}' "$rollback_image")
  if [[ "$visibility" != 1 ]]; then
    # Old readers ignore readerVisible. Never make private files readable on rollback.
    # Query the effective application URL, which can point outside the Compose network.
    private_files=$(APP_IMAGE="$rollback_image" docker compose -f docker-compose.server.yml run \
      --rm -T --no-deps --pull never --entrypoint node app --input-type=commonjs <<'NODE'
const { PrismaClient } = require('@prisma/client')
const db = new PrismaClient()
db.$queryRaw`SELECT EXISTS (
  SELECT 1 FROM "KnowledgeFile" f WHERE to_jsonb(f)->>'readerVisible' = 'false'
) AS restricted`.then(([row]) => console.log(row.restricted))
  .catch(() => { process.exitCode = 1 })
  .finally(() => db.$disconnect())
NODE
    )
    if [[ "$private_files" != false ]]; then
      echo "ERROR: 检测到私有知识文件或无法确认权限，不能切换到不支持文件权限的镜像。" >&2
      exit 1
    fi
  fi
  export APP_IMAGE="$rollback_image"
  docker compose -f docker-compose.server.yml up -d --pull never --no-deps --wait --wait-timeout 120 app
  exit 0
fi

if [ -n "${1:-}" ]; then
  if [[ ! "$1" =~ ^[a-f0-9]{40}$ ]]; then
    echo "ERROR: 无效的部署提交号" >&2
    exit 1
  fi
  export APP_IMAGE="${image_repository}:$1"
fi

echo "=== 拉取新镜像 ==="
df -h . || true
for attempt in 1 2 3; do
  if docker compose -f docker-compose.server.yml pull app; then
    break
  fi

  if [ "$attempt" -eq 3 ]; then
    echo "ERROR: 连续 3 次拉取镜像失败，终止部署。" >&2
    exit 1
  fi

  retry_delay=$((attempt * 10))
  echo "镜像拉取失败，${retry_delay} 秒后重试（$((attempt + 1))/3）..." >&2
  sleep "$retry_delay"
done

echo "=== 启动数据库 ==="
docker compose -f docker-compose.server.yml up -d --no-recreate postgres

echo "=== 等待数据库就绪 ==="
for attempt in {1..30}; do
  if docker compose -f docker-compose.server.yml exec -T postgres pg_isready -t 2 -U "$POSTGRES_USER" -d "$POSTGRES_DB"; then
    break
  fi
  if [ "$attempt" -eq 30 ]; then
    echo "ERROR: PostgreSQL 未就绪，停止迁移和应用更新。" >&2
    exit 1
  fi
  sleep 2
done

echo "=== 检查待执行迁移并按需备份 ==="
backup_dir="$PWD/.deploy-backups"
if [[ -L "$backup_dir" ]]; then
  echo "ERROR: 备份目录不能是符号链接。" >&2
  exit 1
fi
(umask 077 && mkdir -p "$backup_dir")
chmod 700 "$backup_dir"
timeout --foreground 12m docker compose -f docker-compose.server.yml run \
  --rm -T --no-deps --pull never --user "$(id -u):$(id -g)" \
  -v "$backup_dir:/var/backups/blog" app node scripts/deploy-backup.mjs

echo "=== 保留上一版镜像 ==="
current_container_id=$(docker compose -f docker-compose.server.yml ps -a -q app)
if [ -n "$current_container_id" ]; then
  current_image_id=$(docker inspect --format '{{.Image}}' "$current_container_id")
  new_image_id=$(docker image inspect --format '{{.Id}}' "$APP_IMAGE")
  current_state=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$current_container_id")
  if [ "$current_image_id" != "$new_image_id" ]; then
    case "$current_state" in
      healthy|running)
        docker image tag "$current_image_id" "$rollback_image"
        echo "已保留回滚镜像：$rollback_image"
        ;;
      *)
        echo "WARNING: 当前应用状态为 $current_state，保留已有回滚标签，不覆盖。" >&2
        ;;
    esac
  fi
fi

echo "=== 执行数据库迁移 ==="
timeout --foreground 10m docker compose -f docker-compose.server.yml run --rm --no-deps app prisma migrate deploy

echo "=== 启动/更新应用并等待健康检查 ==="
if ! docker compose -f docker-compose.server.yml up -d --no-deps --wait --wait-timeout 120 app; then
  echo "ERROR: 应用启动或健康检查失败，跳过镜像清理。回滚标签为 $rollback_image（如已有上一版）。" >&2
  docker compose -f docker-compose.server.yml ps || true
  exit 1
fi

# Only this repository's labelled CI tags. Docker lists newest images first.
cleanup_revisions() {
  local images rollback active repository tag id users kept=0
  active=$(docker image inspect --format '{{.Id}}' "$APP_IMAGE") || return 1
  rollback=$(docker image ls --no-trunc --format '{{.ID}}' "$rollback_image") || return 1
  images=$(docker image ls --no-trunc --filter 'label=cn.ittx.blog.project=blog-nuxt' \
    --format '{{.Repository}} {{.Tag}} {{.ID}}' "$image_repository") || return 1
  while read -r repository tag id; do
    [[ "$repository" == "$image_repository" && "$tag" =~ ^[a-f0-9]{40}$ && -n "$id" ]] || continue
    kept=$((kept + 1))
    if (( kept <= 5 )) || [[ "$id" == "$active" || "$id" == "$rollback" || "$id" == "${current_image_id:-}" ]]; then
      continue
    fi
    users=$(docker ps -aq --filter "ancestor=$id") || return 1
    [[ -z "$users" ]] || continue
    docker image rm "$repository:$tag" || echo "WARNING: 无法清理旧标签 $tag。" >&2
  done <<< "$images"
}

echo "=== 清理博客的旧版本及悬空镜像 ==="
cleanup_revisions || echo "WARNING: 跳过剩余的旧版本清理。" >&2
if ! docker image prune -f --filter 'label=cn.ittx.blog.project=blog-nuxt'; then
  echo "WARNING: 旧镜像清理失败，应用已通过健康检查，本次部署仍视为成功。" >&2
fi

echo "=== 部署完成 ==="
docker compose -f docker-compose.server.yml ps
