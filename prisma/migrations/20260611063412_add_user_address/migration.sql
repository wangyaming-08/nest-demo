-- AlterTable
ALTER TABLE "users" ADD COLUMN     "address" TEXT;

-- CreateTable
CREATE TABLE "demo_vectors" (
    "id" SERIAL NOT NULL,
    "content" TEXT NOT NULL,
    "category" TEXT,
    "embedding" vector,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "demo_vectors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "langchain_pg_collection" (
    "uuid" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR,
    "cmetadata" JSONB,

    CONSTRAINT "langchain_pg_collection_pkey" PRIMARY KEY ("uuid")
);

-- CreateTable
CREATE TABLE "langchain_pg_embedding" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "document" TEXT,
    "cmetadata" JSONB,
    "embedding" vector,
    "collection_id" UUID,

    CONSTRAINT "langchain_pg_embedding_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_langchain_pg_collection_name" ON "langchain_pg_collection"("name");

-- AddForeignKey
ALTER TABLE "langchain_pg_embedding" ADD CONSTRAINT "langchain_pg_embedding_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "langchain_pg_collection"("uuid") ON DELETE CASCADE ON UPDATE NO ACTION;
