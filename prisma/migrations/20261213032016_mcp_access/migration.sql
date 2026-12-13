-- CreateTable
CREATE TABLE "McpAccess" (
    "userId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "McpAccess_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "McpAccess" ADD CONSTRAINT "McpAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
