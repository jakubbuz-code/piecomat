-- CreateEnum
CREATE TYPE "RodzajKontroli" AS ENUM ('LINK_DOKUMENTU', 'WIEK_CENY', 'LISTA_ZUM');

-- CreateEnum
CREATE TYPE "StatusUwagi" AS ENUM ('OTWARTA', 'ROZPATRZONA');

-- CreateTable
CREATE TABLE "UwagaKontrolna" (
    "id" TEXT NOT NULL,
    "rodzaj" "RodzajKontroli" NOT NULL,
    "produktId" TEXT,
    "obiekt" TEXT NOT NULL,
    "obiektId" TEXT NOT NULL,
    "opis" TEXT NOT NULL,
    "szczegoly" JSONB,
    "odcisk" TEXT NOT NULL,
    "status" "StatusUwagi" NOT NULL DEFAULT 'OTWARTA',
    "wykryto" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ostatnioWykryto" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rozpatrzyl" TEXT,
    "rozpatrzono" TIMESTAMP(3),
    "notatka" TEXT,

    CONSTRAINT "UwagaKontrolna_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SprawdzenieLinku" (
    "url" TEXT NOT NULL,
    "sprawdzono" TIMESTAMP(3) NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "kodHttp" INTEGER,
    "blad" TEXT,
    "bledyZRzedu" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SprawdzenieLinku_pkey" PRIMARY KEY ("url")
);

-- CreateTable
CREATE TABLE "BladSerwera" (
    "id" TEXT NOT NULL,
    "kiedy" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "idZadania" TEXT NOT NULL,
    "trasa" TEXT,
    "metoda" TEXT,
    "rodzaj" TEXT NOT NULL,
    "komunikat" TEXT NOT NULL,
    "skrot" TEXT,

    CONSTRAINT "BladSerwera_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UwagaKontrolna_status_rodzaj_idx" ON "UwagaKontrolna"("status", "rodzaj");

-- CreateIndex
CREATE UNIQUE INDEX "UwagaKontrolna_rodzaj_obiektId_key" ON "UwagaKontrolna"("rodzaj", "obiektId");

-- CreateIndex
CREATE INDEX "BladSerwera_kiedy_idx" ON "BladSerwera"("kiedy");

-- AddForeignKey
ALTER TABLE "UwagaKontrolna" ADD CONSTRAINT "UwagaKontrolna_produktId_fkey" FOREIGN KEY ("produktId") REFERENCES "Produkt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

