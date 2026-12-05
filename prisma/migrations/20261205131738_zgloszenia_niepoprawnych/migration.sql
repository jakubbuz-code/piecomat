-- CreateEnum
CREATE TYPE "StatusZgloszenia" AS ENUM ('OCZEKUJE', 'UZNANE', 'ODRZUCONE');

-- AlterTable
ALTER TABLE "Zapytanie" ADD COLUMN     "przyjeto" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ZgloszenieNiepoprawne" (
    "id" TEXT NOT NULL,
    "zapytanieId" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "powod" TEXT NOT NULL,
    "opis" TEXT,
    "zglosil" TEXT NOT NULL,
    "status" "StatusZgloszenia" NOT NULL DEFAULT 'OCZEKUJE',
    "uzasadnienie" TEXT,
    "rozpatrzyl" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rozpatrzono" TIMESTAMP(3),

    CONSTRAINT "ZgloszenieNiepoprawne_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ZgloszenieNiepoprawne_zapytanieId_key" ON "ZgloszenieNiepoprawne"("zapytanieId");

-- CreateIndex
CREATE INDEX "ZgloszenieNiepoprawne_status_utworzono_idx" ON "ZgloszenieNiepoprawne"("status", "utworzono");

-- CreateIndex
CREATE INDEX "Zapytanie_instalatorId_status_idx" ON "Zapytanie"("instalatorId", "status");

-- AddForeignKey
ALTER TABLE "ZgloszenieNiepoprawne" ADD CONSTRAINT "ZgloszenieNiepoprawne_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZgloszenieNiepoprawne" ADD CONSTRAINT "ZgloszenieNiepoprawne_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
