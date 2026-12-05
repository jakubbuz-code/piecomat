-- Faza E (etapy 14–15): hurtownie, profile mapowania, importy cenników, historia cen, reguły marży (puste), zamówienia do hurtowni.
-- CreateEnum
CREATE TYPE "StatusImportu" AS ENUM ('PODGLAD', 'ZATWIERDZONY', 'ODRZUCONY');

-- CreateEnum
CREATE TYPE "ZakresMarzy" AS ENUM ('GLOBALNA', 'KATEGORIA', 'PRODUCENT', 'PRODUKT');

-- CreateEnum
CREATE TYPE "StatusZamowienia" AS ENUM ('SZKIC', 'DO_WYSLANIA', 'WYSLANE', 'POTWIERDZONE', 'DOSTARCZONE', 'ANULOWANE', 'ZWROT', 'REKLAMACJA');

-- AlterTable
ALTER TABLE "Cena" ADD COLUMN     "autor" TEXT,
ADD COLUMN     "demo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "dostepnosc" TEXT,
ADD COLUMN     "hurtowniaId" TEXT,
ADD COLUMN     "importId" TEXT,
ADD COLUMN     "jednostka" TEXT,
ADD COLUMN     "kodHurtowni" TEXT,
ADD COLUMN     "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Produkt" ADD COLUMN     "ean" TEXT,
ADD COLUMN     "kodProducenta" TEXT;

-- CreateTable
CREATE TABLE "Hurtownia" (
    "id" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,
    "email" TEXT,
    "aktywna" BOOLEAN NOT NULL DEFAULT true,
    "notatka" TEXT,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Hurtownia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfilMapowania" (
    "id" TEXT NOT NULL,
    "hurtowniaId" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,
    "format" TEXT NOT NULL DEFAULT 'csv',
    "kodowanie" TEXT NOT NULL DEFAULT 'auto',
    "separator" TEXT NOT NULL DEFAULT 'auto',
    "dziesietny" TEXT NOT NULL DEFAULT 'auto',
    "naglowek" BOOLEAN NOT NULL DEFAULT true,
    "pominWierszy" INTEGER NOT NULL DEFAULT 0,
    "kolumny" JSONB NOT NULL,
    "zmienil" TEXT,
    "zmieniono" TIMESTAMP(3) NOT NULL,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfilMapowania_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportCennika" (
    "id" TEXT NOT NULL,
    "hurtowniaId" TEXT NOT NULL,
    "profilId" TEXT,
    "status" "StatusImportu" NOT NULL DEFAULT 'PODGLAD',
    "plikNazwa" TEXT NOT NULL,
    "plikSha256" TEXT NOT NULL,
    "rozmiar" INTEGER NOT NULL,
    "kodowanie" TEXT,
    "separator" TEXT,
    "surowe" JSONB NOT NULL,
    "raport" JSONB,
    "wierszy" INTEGER NOT NULL DEFAULT 0,
    "dopasowane" INTEGER NOT NULL DEFAULT 0,
    "nowe" INTEGER NOT NULL DEFAULT 0,
    "bledy" INTEGER NOT NULL DEFAULT 0,
    "obowiazujeOd" TIMESTAMP(3) NOT NULL,
    "utworzyl" TEXT NOT NULL,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zdecydowal" TEXT,
    "zdecydowano" TIMESTAMP(3),
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ImportCennika_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PowiazanieHurtowni" (
    "id" TEXT NOT NULL,
    "hurtowniaId" TEXT NOT NULL,
    "klucz" TEXT NOT NULL,
    "produktId" TEXT NOT NULL,
    "autor" TEXT NOT NULL,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PowiazanieHurtowni_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegulaMarzy" (
    "id" TEXT NOT NULL,
    "zakres" "ZakresMarzy" NOT NULL,
    "kategoriaId" TEXT,
    "producentId" TEXT,
    "produktId" TEXT,
    "marzaProc" DECIMAL(65,30),
    "obowiazujeOd" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "autor" TEXT NOT NULL,
    "notatka" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RegulaMarzy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ZamowienieHurtowni" (
    "id" TEXT NOT NULL,
    "numer" TEXT NOT NULL,
    "hurtowniaId" TEXT NOT NULL,
    "zapytanieId" TEXT,
    "status" "StatusZamowienia" NOT NULL DEFAULT 'SZKIC',
    "notatka" TEXT,
    "historia" JSONB NOT NULL,
    "utworzyl" TEXT NOT NULL,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMP(3) NOT NULL,
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ZamowienieHurtowni_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PozycjaZamowienia" (
    "id" TEXT NOT NULL,
    "zamowienieId" TEXT NOT NULL,
    "produktId" TEXT,
    "nazwa" TEXT NOT NULL,
    "ilosc" DECIMAL(65,30) NOT NULL,
    "jednostka" TEXT NOT NULL,
    "ean" TEXT,
    "kodProducenta" TEXT,
    "cenaZakupuNetto" DECIMAL(65,30),
    "uwaga" TEXT,

    CONSTRAINT "PozycjaZamowienia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Hurtownia_nazwa_key" ON "Hurtownia"("nazwa");

-- CreateIndex
CREATE UNIQUE INDEX "ProfilMapowania_hurtowniaId_nazwa_key" ON "ProfilMapowania"("hurtowniaId", "nazwa");

-- CreateIndex
CREATE INDEX "ImportCennika_hurtowniaId_utworzono_idx" ON "ImportCennika"("hurtowniaId", "utworzono");

-- CreateIndex
CREATE UNIQUE INDEX "PowiazanieHurtowni_hurtowniaId_klucz_key" ON "PowiazanieHurtowni"("hurtowniaId", "klucz");

-- CreateIndex
CREATE INDEX "RegulaMarzy_zakres_obowiazujeOd_idx" ON "RegulaMarzy"("zakres", "obowiazujeOd");

-- CreateIndex
CREATE UNIQUE INDEX "ZamowienieHurtowni_numer_key" ON "ZamowienieHurtowni"("numer");

-- CreateIndex
CREATE INDEX "ZamowienieHurtowni_status_utworzono_idx" ON "ZamowienieHurtowni"("status", "utworzono");

-- CreateIndex
CREATE INDEX "Cena_produktId_obowiazujeOd_idx" ON "Cena"("produktId", "obowiazujeOd");

-- CreateIndex
CREATE INDEX "Cena_hurtowniaId_idx" ON "Cena"("hurtowniaId");

-- CreateIndex
CREATE UNIQUE INDEX "Produkt_ean_key" ON "Produkt"("ean");

-- CreateIndex
CREATE INDEX "Produkt_kodProducenta_idx" ON "Produkt"("kodProducenta");

-- AddForeignKey
ALTER TABLE "Cena" ADD CONSTRAINT "Cena_hurtowniaId_fkey" FOREIGN KEY ("hurtowniaId") REFERENCES "Hurtownia"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cena" ADD CONSTRAINT "Cena_importId_fkey" FOREIGN KEY ("importId") REFERENCES "ImportCennika"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfilMapowania" ADD CONSTRAINT "ProfilMapowania_hurtowniaId_fkey" FOREIGN KEY ("hurtowniaId") REFERENCES "Hurtownia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportCennika" ADD CONSTRAINT "ImportCennika_hurtowniaId_fkey" FOREIGN KEY ("hurtowniaId") REFERENCES "Hurtownia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportCennika" ADD CONSTRAINT "ImportCennika_profilId_fkey" FOREIGN KEY ("profilId") REFERENCES "ProfilMapowania"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PowiazanieHurtowni" ADD CONSTRAINT "PowiazanieHurtowni_hurtowniaId_fkey" FOREIGN KEY ("hurtowniaId") REFERENCES "Hurtownia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PowiazanieHurtowni" ADD CONSTRAINT "PowiazanieHurtowni_produktId_fkey" FOREIGN KEY ("produktId") REFERENCES "Produkt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegulaMarzy" ADD CONSTRAINT "RegulaMarzy_kategoriaId_fkey" FOREIGN KEY ("kategoriaId") REFERENCES "Kategoria"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegulaMarzy" ADD CONSTRAINT "RegulaMarzy_producentId_fkey" FOREIGN KEY ("producentId") REFERENCES "Producent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegulaMarzy" ADD CONSTRAINT "RegulaMarzy_produktId_fkey" FOREIGN KEY ("produktId") REFERENCES "Produkt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZamowienieHurtowni" ADD CONSTRAINT "ZamowienieHurtowni_hurtowniaId_fkey" FOREIGN KEY ("hurtowniaId") REFERENCES "Hurtownia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZamowienieHurtowni" ADD CONSTRAINT "ZamowienieHurtowni_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PozycjaZamowienia" ADD CONSTRAINT "PozycjaZamowienia_zamowienieId_fkey" FOREIGN KEY ("zamowienieId") REFERENCES "ZamowienieHurtowni"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PozycjaZamowienia" ADD CONSTRAINT "PozycjaZamowienia_produktId_fkey" FOREIGN KEY ("produktId") REFERENCES "Produkt"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Numeracja zamówień do hurtowni (ZH-rok-00001).
CREATE SEQUENCE IF NOT EXISTS zamowienie_hurtowni_numer_seq START 1;
