-- CreateEnum
CREATE TYPE "WynikKontaktuPomostowego" AS ENUM ('SPOTKANIE_UMOWIONE', 'KONTAKT_STRACONY');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "WynikPrzydzialu" ADD VALUE 'SPOTKANIE';
ALTER TYPE "WynikPrzydzialu" ADD VALUE 'STRACONY';

-- AlterTable
ALTER TABLE "Instalator" ADD COLUMN     "powodBlokady" TEXT,
ADD COLUMN     "zablokowanoPrzydzialy" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PolaczenieTelefoniczne" ADD COLUMN     "nagranieUrl" TEXT,
ADD COLUMN     "nagranieUsunieto" TIMESTAMP(3),
ADD COLUMN     "przydzialId" TEXT;

-- CreateTable
CREATE TABLE "WynikKontaktu" (
    "id" TEXT NOT NULL,
    "zapytanieId" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "przydzialId" TEXT,
    "wynik" "WynikKontaktuPomostowego" NOT NULL,
    "terminSpotkania" TIMESTAMP(3),
    "powod" TEXT,
    "opis" TEXT,
    "kto" TEXT NOT NULL,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ankietaSkrot" TEXT,
    "ankietaWyslano" TIMESTAMP(3),
    "wizytaPotwierdzona" BOOLEAN,
    "ankietaOdpowiedziano" TIMESTAMP(3),
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "WynikKontaktu_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SprzecznoscPolaczenia" (
    "id" TEXT NOT NULL,
    "polaczenieId" TEXT NOT NULL,
    "wynikKontaktuId" TEXT,
    "instalatorId" TEXT NOT NULL,
    "opis" TEXT NOT NULL,
    "kto" TEXT NOT NULL,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "SprzecznoscPolaczenia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WynikKontaktu_przydzialId_key" ON "WynikKontaktu"("przydzialId");

-- CreateIndex
CREATE UNIQUE INDEX "WynikKontaktu_ankietaSkrot_key" ON "WynikKontaktu"("ankietaSkrot");

-- CreateIndex
CREATE INDEX "WynikKontaktu_instalatorId_utworzono_idx" ON "WynikKontaktu"("instalatorId", "utworzono");

-- CreateIndex
CREATE INDEX "WynikKontaktu_wynik_terminSpotkania_idx" ON "WynikKontaktu"("wynik", "terminSpotkania");

-- CreateIndex
CREATE INDEX "WynikKontaktu_zapytanieId_idx" ON "WynikKontaktu"("zapytanieId");

-- CreateIndex
CREATE UNIQUE INDEX "SprzecznoscPolaczenia_polaczenieId_key" ON "SprzecznoscPolaczenia"("polaczenieId");

-- CreateIndex
CREATE INDEX "SprzecznoscPolaczenia_instalatorId_utworzono_idx" ON "SprzecznoscPolaczenia"("instalatorId", "utworzono");

-- AddForeignKey
ALTER TABLE "WynikKontaktu" ADD CONSTRAINT "WynikKontaktu_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WynikKontaktu" ADD CONSTRAINT "WynikKontaktu_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SprzecznoscPolaczenia" ADD CONSTRAINT "SprzecznoscPolaczenia_polaczenieId_fkey" FOREIGN KEY ("polaczenieId") REFERENCES "PolaczenieTelefoniczne"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SprzecznoscPolaczenia" ADD CONSTRAINT "SprzecznoscPolaczenia_wynikKontaktuId_fkey" FOREIGN KEY ("wynikKontaktuId") REFERENCES "WynikKontaktu"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SprzecznoscPolaczenia" ADD CONSTRAINT "SprzecznoscPolaczenia_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
