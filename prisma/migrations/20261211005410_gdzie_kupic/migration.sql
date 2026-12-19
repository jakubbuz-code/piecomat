-- CreateEnum
CREATE TYPE "RodzajZrodlaOfert" AS ENUM ('FEED_XML', 'FEED_CSV', 'CENEO_API', 'RECZNE');

-- CreateEnum
CREATE TYPE "DostepnoscOferty" AS ENUM ('DOSTEPNY', 'DO_3_DNI', 'DO_TYGODNIA', 'POWYZEJ_TYGODNIA', 'NA_ZAMOWIENIE', 'NIEDOSTEPNY', 'BRAK_INFORMACJI');

-- CreateEnum
CREATE TYPE "StatusDopasowania" AS ENUM ('OCZEKUJE', 'POWIAZANE', 'POMINIETE');

-- CreateTable
CREATE TABLE "ZrodloOfert" (
    "id" TEXT NOT NULL,
    "sklep" TEXT NOT NULL,
    "rodzaj" "RodzajZrodlaOfert" NOT NULL,
    "adresFeedu" TEXT,
    "szablonLinku" TEXT,
    "program" TEXT,
    "waznoscGodzin" INTEGER NOT NULL DEFAULT 72,
    "aktywne" BOOLEAN NOT NULL DEFAULT true,
    "notatka" TEXT,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "ostatniImport" TIMESTAMP(3),
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ZrodloOfert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfertaSklepu" (
    "id" TEXT NOT NULL,
    "zrodloId" TEXT NOT NULL,
    "produktId" TEXT NOT NULL,
    "klucz" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "cenaBrutto" DECIMAL(65,30) NOT NULL,
    "kosztDostawy" DECIMAL(65,30),
    "dostawaOpis" TEXT,
    "dostepnosc" "DostepnoscOferty" NOT NULL DEFAULT 'BRAK_INFORMACJI',
    "aktualizacja" TIMESTAMP(3) NOT NULL,
    "aktywna" BOOLEAN NOT NULL DEFAULT true,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfertaSklepu_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportOfert" (
    "id" TEXT NOT NULL,
    "zrodloId" TEXT NOT NULL,
    "plikNazwa" TEXT NOT NULL,
    "wierszy" INTEGER NOT NULL DEFAULT 0,
    "dopasowane" INTEGER NOT NULL DEFAULT 0,
    "doKolejki" INTEGER NOT NULL DEFAULT 0,
    "wylaczone" INTEGER NOT NULL DEFAULT 0,
    "bledy" INTEGER NOT NULL DEFAULT 0,
    "raport" JSONB,
    "utworzyl" TEXT NOT NULL,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImportOfert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DopasowanieOferty" (
    "id" TEXT NOT NULL,
    "zrodloId" TEXT NOT NULL,
    "klucz" TEXT NOT NULL,
    "ean" TEXT,
    "kodProducenta" TEXT,
    "nazwa" TEXT,
    "cenaBrutto" DECIMAL(65,30),
    "url" TEXT,
    "status" "StatusDopasowania" NOT NULL DEFAULT 'OCZEKUJE',
    "produktId" TEXT,
    "zdecydowal" TEXT,
    "ostatnio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DopasowanieOferty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KlikniecieOferty" (
    "id" TEXT NOT NULL,
    "ofertaId" TEXT NOT NULL,
    "zrodloId" TEXT NOT NULL,
    "produktId" TEXT NOT NULL,
    "miejsce" TEXT,
    "cenaBrutto" DECIMAL(65,30) NOT NULL,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KlikniecieOferty_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ZrodloOfert_sklep_key" ON "ZrodloOfert"("sklep");

-- CreateIndex
CREATE INDEX "OfertaSklepu_produktId_aktywna_idx" ON "OfertaSklepu"("produktId", "aktywna");

-- CreateIndex
CREATE UNIQUE INDEX "OfertaSklepu_zrodloId_klucz_key" ON "OfertaSklepu"("zrodloId", "klucz");

-- CreateIndex
CREATE INDEX "ImportOfert_zrodloId_utworzono_idx" ON "ImportOfert"("zrodloId", "utworzono");

-- CreateIndex
CREATE INDEX "DopasowanieOferty_status_idx" ON "DopasowanieOferty"("status");

-- CreateIndex
CREATE UNIQUE INDEX "DopasowanieOferty_zrodloId_klucz_key" ON "DopasowanieOferty"("zrodloId", "klucz");

-- CreateIndex
CREATE INDEX "KlikniecieOferty_zrodloId_utworzono_idx" ON "KlikniecieOferty"("zrodloId", "utworzono");

-- CreateIndex
CREATE INDEX "KlikniecieOferty_utworzono_idx" ON "KlikniecieOferty"("utworzono");

-- AddForeignKey
ALTER TABLE "OfertaSklepu" ADD CONSTRAINT "OfertaSklepu_zrodloId_fkey" FOREIGN KEY ("zrodloId") REFERENCES "ZrodloOfert"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfertaSklepu" ADD CONSTRAINT "OfertaSklepu_produktId_fkey" FOREIGN KEY ("produktId") REFERENCES "Produkt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportOfert" ADD CONSTRAINT "ImportOfert_zrodloId_fkey" FOREIGN KEY ("zrodloId") REFERENCES "ZrodloOfert"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DopasowanieOferty" ADD CONSTRAINT "DopasowanieOferty_zrodloId_fkey" FOREIGN KEY ("zrodloId") REFERENCES "ZrodloOfert"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DopasowanieOferty" ADD CONSTRAINT "DopasowanieOferty_produktId_fkey" FOREIGN KEY ("produktId") REFERENCES "Produkt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KlikniecieOferty" ADD CONSTRAINT "KlikniecieOferty_ofertaId_fkey" FOREIGN KEY ("ofertaId") REFERENCES "OfertaSklepu"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KlikniecieOferty" ADD CONSTRAINT "KlikniecieOferty_zrodloId_fkey" FOREIGN KEY ("zrodloId") REFERENCES "ZrodloOfert"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
