-- For psql only. Default invocation is read-only. Review equivalent indexes and
-- EXPLAIN plans first. Enable one candidate at a time with -v NAME=on.
\set ON_ERROR_STOP on
SELECT tablename, indexname, indexdef FROM pg_indexes
 WHERE schemaname = current_schema() AND tablename IN ('Post', 'PostTag');
SET lock_timeout = '3s';
\if :{?tag_lookup}
  \if :tag_lookup
    CREATE INDEX CONCURRENTLY IF NOT EXISTS "PostTag_tagId_postId_idx" ON "PostTag" ("tagId", "postId");
  \endif
\endif
\if :{?popular}
  \if :popular
    CREATE INDEX CONCURRENTLY IF NOT EXISTS "Post_status_views_date_id_idx"
      ON "Post" ("status", "viewCount" DESC, "publishedAt" DESC, "id" DESC);
  \endif
\endif
\if :{?search}
  \if :search
    -- Requires pg_trgm to be available in the current search_path.
    CREATE INDEX CONCURRENTLY IF NOT EXISTS "Post_search_trgm_idx" ON "Post"
      USING gin ("title" gin_trgm_ops, "summary" gin_trgm_ops, "content" gin_trgm_ops);
  \endif
\endif
