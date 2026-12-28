-- The original init was a marker for pre-existing tables. Never change an
-- existing installation's columns, defaults, sequences, constraints or rows.
DO $baseline$
BEGIN
  IF to_regclass('"Post"') IS NOT NULL OR to_regclass('"User"') IS NOT NULL
     OR to_regclass('"Category"') IS NOT NULL OR to_regclass('"Tag"') IS NOT NULL
     OR to_regclass('"PostTag"') IS NOT NULL THEN
    RETURN;
  END IF;

  CREATE TYPE "Role" AS ENUM ('ADMIN');
  CREATE TYPE "PostStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

  CREATE TABLE "User" (
    "id" SERIAL PRIMARY KEY,
    "username" TEXT NOT NULL UNIQUE,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'ADMIN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
  );

  CREATE TABLE "Category" (
    "id" SERIAL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL UNIQUE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
  );

  CREATE TABLE "Tag" (
    "id" SERIAL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL UNIQUE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
  );

  CREATE TABLE "Post" (
    "id" SERIAL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL UNIQUE,
    "summary" TEXT,
    "content" TEXT NOT NULL,
    "cover" TEXT,
    "status" "PostStatus" NOT NULL DEFAULT 'DRAFT',
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "categoryId" INTEGER REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3)
  );

  CREATE INDEX "Post_slug_idx" ON "Post"("slug");
  CREATE INDEX "Post_status_idx" ON "Post"("status");
  CREATE INDEX "Post_publishedAt_idx" ON "Post"("publishedAt");
  CREATE INDEX "Post_categoryId_idx" ON "Post"("categoryId");

  CREATE TABLE "PostTag" (
    "postId" INTEGER NOT NULL REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "tagId" INTEGER NOT NULL REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    PRIMARY KEY ("postId", "tagId")
  );
END
$baseline$;
