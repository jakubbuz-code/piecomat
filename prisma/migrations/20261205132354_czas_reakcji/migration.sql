-- CreateEnum
CREATE TYPE "WynikPrzydzialu" AS ENUM ('AKTYWNY', 'PRZYJETY', 'ODRZUCONY', 'WYGASLY', 'COFNIETY');

-- AlterTable
ALTER TABLE "Zapytanie" ADD COLUMN     "terminPrzyjecia" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PrzydzialZapytania" (
    "id" TEXT NOT NULL,
    "zapytanieId" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "przydzielono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "termin" TIMESTAMP(3),
    "zakonczono" TIMESTAMP(3),
    "wynik" "WynikPrzydzialu" NOT NULL DEFAULT 'AKTYWNY',

    CONSTRAINT "PrzydzialZapytania_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PrzydzialZapytania_wynik_termin_idx" ON "PrzydzialZapytania"("wynik", "termin");

-- CreateIndex
CREATE INDEX "PrzydzialZapytania_instalatorId_wynik_idx" ON "PrzydzialZapytania"("instalatorId", "wynik");

-- CreateIndex
CREATE INDEX "PrzydzialZapytania_zapytanieId_idx" ON "PrzydzialZapytania"("zapytanieId");

-- AddForeignKey
ALTER TABLE "PrzydzialZapytania" ADD CONSTRAINT "PrzydzialZapytania_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrzydzialZapytania" ADD CONSTRAINT "PrzydzialZapytania_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
