-- CreateEnum
CREATE TYPE "TypZapytania" AS ENUM ('WYCENA', 'OGLEDZINY', 'SPRAWDZENIE_OFERTY');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EtapSciezki" ADD VALUE 'PRZEWODNIK_START';
ALTER TYPE "EtapSciezki" ADD VALUE 'PRZEWODNIK_KROK';
ALTER TYPE "EtapSciezki" ADD VALUE 'PRZEWODNIK_WYNIK';
ALTER TYPE "EtapSciezki" ADD VALUE 'KLIK_GDZIE_KUPIC';
ALTER TYPE "EtapSciezki" ADD VALUE 'ZAPYTANIE_START';
ALTER TYPE "EtapSciezki" ADD VALUE 'KARTA_DOMU_PDF';

-- AlterTable
ALTER TABLE "Zapytanie" ADD COLUMN     "atrybucja" JSONB,
ADD COLUMN     "dotacja" JSONB,
ADD COLUMN     "kwotaOfertyBrutto" INTEGER,
ADD COLUMN     "mocKw" DOUBLE PRECISION,
ADD COLUMN     "przebiegLejka" TEXT,
ADD COLUMN     "typZapytania" "TypZapytania" NOT NULL DEFAULT 'WYCENA',
ADD COLUMN     "wiadomosc" TEXT;

-- AlterTable
ALTER TABLE "ZdarzenieSciezki" ADD COLUMN     "kanal" TEXT,
ADD COLUMN     "krok" INTEGER,
ADD COLUMN     "przebieg" TEXT;

-- CreateIndex
CREATE INDEX "ZdarzenieSciezki_przebieg_idx" ON "ZdarzenieSciezki"("przebieg");
