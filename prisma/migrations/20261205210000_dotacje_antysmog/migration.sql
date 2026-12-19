-- Dotacje (wersjonowane reguły Czyste Powietrze) i reguły antysmogowe z historią.
-- AlterTable
ALTER TABLE "RegulaAntysmogowa" ADD COLUMN     "demo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "gmina" TEXT,
ADD COLUMN     "grupa" TEXT,
ADD COLUMN     "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "wersja" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "zmienil" TEXT;

-- Istniejące wiersze: każda reguła staje się własną grupą wersji.
UPDATE "RegulaAntysmogowa" SET "grupa" = "id" WHERE "grupa" IS NULL;
ALTER TABLE "RegulaAntysmogowa" ALTER COLUMN "grupa" SET NOT NULL;

-- AlterTable
ALTER TABLE "RegulaDotacji" ADD COLUMN     "demo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "notatka" TEXT,
ADD COLUMN     "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "RegulaAntysmogowa_wojewodztwoId_gmina_idx" ON "RegulaAntysmogowa"("wojewodztwoId", "gmina");

-- CreateIndex
CREATE UNIQUE INDEX "RegulaAntysmogowa_grupa_wersja_key" ON "RegulaAntysmogowa"("grupa", "wersja");

-- CreateIndex
CREATE UNIQUE INDEX "RegulaDotacji_program_wersja_key" ON "RegulaDotacji"("program", "wersja");

-- AddForeignKey
ALTER TABLE "RegulaAntysmogowa" ADD CONSTRAINT "RegulaAntysmogowa_wojewodztwoId_fkey" FOREIGN KEY ("wojewodztwoId") REFERENCES "Wojewodztwo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

