-- AlterTable
ALTER TABLE "PolaczenieCrm" ADD COLUMN     "sekret" TEXT,
ADD COLUMN     "zmieniono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "KluczApi" (
    "id" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "prefiks" TEXT NOT NULL,
    "skrot" TEXT NOT NULL,
    "nazwa" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ostatnieUzycie" TIMESTAMP(3),
    "uniewazniony" TIMESTAMP(3),

    CONSTRAINT "KluczApi_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "KluczApi_prefiks_key" ON "KluczApi"("prefiks");

-- AddForeignKey
ALTER TABLE "KluczApi" ADD CONSTRAINT "KluczApi_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
