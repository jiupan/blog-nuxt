BEGIN;
-- Fail fast instead of queuing production writers behind a long transaction.
SET LOCAL lock_timeout = '5s';
CREATE TABLE "PostSlug" (
  "slug" TEXT PRIMARY KEY,
  "postId" INTEGER NOT NULL REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "PostSlug_postId_idx" ON "PostSlug"("postId");

-- This also covers writes from older application versions during a rolling upgrade.
CREATE FUNCTION register_post_slug() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW."slug" IS DISTINCT FROM OLD."slug" THEN
    INSERT INTO "PostSlug" ("slug", "postId") VALUES (NEW."slug", NEW."id");
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER post_slug_history AFTER INSERT OR UPDATE OF "slug" ON "Post"
  FOR EACH ROW EXECUTE FUNCTION register_post_slug();

INSERT INTO "PostSlug" ("slug", "postId") SELECT "slug", "id" FROM "Post";
COMMIT;
