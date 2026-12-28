-- Disposable benchmark database only. No site data or persistent index changes.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE TEMP TABLE bench_posts AS
SELECT i AS id, '文章' || i AS title, '摘要' || i AS summary,
  repeat('示例正文数据库性能测试', 25) || CASE WHEN i % 1000 = 0 THEN 'needle' ELSE '' END AS content,
  now() - i * interval '1 minute' AS published, i * 123 % 991 AS views, i % 10 <> 1 AS visible
FROM generate_series(1, 10000) i;
ALTER TABLE bench_posts ADD PRIMARY KEY (id);
CREATE INDEX ON bench_posts (published);
CREATE TEMP TABLE bench_tags AS SELECT i AS post, (i + n) % 500 AS tag
FROM generate_series(1, 10000) i CROSS JOIN generate_series(1, 3) n;
ALTER TABLE bench_tags ADD PRIMARY KEY (post,tag);
ANALYZE bench_posts;
ANALYZE bench_tags;
CREATE TEMP VIEW bench_search AS SELECT id FROM bench_posts WHERE visible AND published <= now()
  AND (title ILIKE '%needle%' OR summary ILIKE '%needle%' OR content ILIKE '%needle%') LIMIT 10;
CREATE TEMP VIEW bench_popular AS SELECT id FROM bench_posts WHERE visible AND published <= now()
  ORDER BY views DESC, published DESC, id DESC LIMIT 10;
CREATE TEMP VIEW bench_tag AS SELECT p.id FROM bench_posts p JOIN bench_tags t ON p.id=t.post
  WHERE t.tag=42 AND p.visible AND p.published <= now() ORDER BY p.published DESC, p.id DESC LIMIT 10;
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM bench_search;
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM bench_popular;
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM bench_tag;
CREATE INDEX ON bench_posts USING gin (title gin_trgm_ops, summary gin_trgm_ops, content gin_trgm_ops);
CREATE INDEX ON bench_posts (views DESC, published DESC, id DESC) WHERE visible;
CREATE INDEX ON bench_tags (tag,post);
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM bench_search;
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM bench_popular;
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM bench_tag;
ROLLBACK;
