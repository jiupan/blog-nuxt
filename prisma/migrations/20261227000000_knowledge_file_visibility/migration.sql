-- Keep the previous audience for existing files, restrict new uploads by default.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE "KnowledgeFile" ADD COLUMN "readerVisible" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "KnowledgeFile" ALTER COLUMN "readerVisible" SET DEFAULT false;
COMMIT;
