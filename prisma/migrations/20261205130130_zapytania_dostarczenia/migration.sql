/*
  Warnings:

  - Added the required column `zmieniono` to the `Dostarczenie` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Dostarczenie" ADD COLUMN     "cel" TEXT,
ADD COLUMN     "czasMs" INTEGER,
ADD COLUMN     "nastepnaProba" TIMESTAMP(3),
ADD COLUMN     "zmieniono" TIMESTAMP(3) NOT NULL;

-- AlterTable
ALTER TABLE "Zapytanie" ADD COLUMN     "kategoria" TEXT,
ADD COLUMN     "powiat" TEXT,
ADD COLUMN     "produktSlug" TEXT,
ADD COLUMN     "termin" TEXT,
ADD COLUMN     "wersja" TEXT,
ADD COLUMN     "wojewodztwo" TEXT;

-- CreateIndex
CREATE INDEX "Dostarczenie_status_nastepnaProba_idx" ON "Dostarczenie"("status", "nastepnaProba");

-- CreateIndex
CREATE INDEX "Zapytanie_telefon_utworzono_idx" ON "Zapytanie"("telefon", "utworzono");
