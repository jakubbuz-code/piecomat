-- CreateEnum
CREATE TYPE "StatusSerwisu" AS ENUM ('NOWE', 'UMOWIONE', 'WYKONANE', 'ANULOWANE');

-- CreateEnum
CREATE TYPE "StatusOpinii" AS ENUM ('OCZEKUJE', 'ZATWIERDZONA', 'ODRZUCONA');

-- CreateEnum
CREATE TYPE "EtapSciezki" AS ENUM ('START_DOBORU', 'WYNIK', 'ZAPYTANIE', 'PRZYJETE', 'MONTAZ');

-- AlterEnum
ALTER TYPE "StatusZapytania" ADD VALUE 'MONTAZ_ZAKONCZONY' AFTER 'MONTAZ';

-- AlterTable
ALTER TABLE "Produkt" ADD COLUMN     "interwalPrzegladuMies" INTEGER,
ADD COLUMN     "interwalPrzegladuStrona" INTEGER,
ADD COLUMN     "interwalPrzegladuZrodlo" TEXT;

-- CreateTable
CREATE TABLE "Instalacja" (
    "id" TEXT NOT NULL,
    "zapytanieId" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "produktSlug" TEXT,
    "urzadzenie" TEXT NOT NULL,
    "numerSeryjny" TEXT,
    "dataMontazu" TIMESTAMP(3) NOT NULL,
    "ostatniPrzeglad" TIMESTAMP(3),
    "przypomnieniaWylaczone" TIMESTAMP(3),
    "zglosil" TEXT NOT NULL,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Instalacja_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrzypomnieniePrzegladu" (
    "id" TEXT NOT NULL,
    "instalacjaId" TEXT NOT NULL,
    "terminPrzegladu" TIMESTAMP(3) NOT NULL,
    "numer" INTEGER NOT NULL,
    "kanal" TEXT NOT NULL DEFAULT 'email',
    "wiadomoscId" TEXT,
    "wyslano" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrzypomnieniePrzegladu_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ZapytanieSerwisowe" (
    "id" TEXT NOT NULL,
    "instalacjaId" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "terminPrzegladu" TIMESTAMP(3) NOT NULL,
    "status" "StatusSerwisu" NOT NULL DEFAULT 'NOWE',
    "umowiono" TIMESTAMP(3),
    "wykonano" TIMESTAMP(3),
    "notatka" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ZapytanieSerwisowe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WniosekDotacji" (
    "id" TEXT NOT NULL,
    "zapytanieId" TEXT NOT NULL,
    "program" TEXT NOT NULL DEFAULT 'Czyste Powietrze',
    "scenariusz" TEXT,
    "etap" TEXT NOT NULL,
    "terminUzupelnienia" TIMESTAMP(3),
    "odhaczone" JSONB,
    "uwagi" TEXT,
    "przypomnianoBraki" TIMESTAMP(3),
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WniosekDotacji_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DokumentWniosku" (
    "id" TEXT NOT NULL,
    "wniosekId" TEXT NOT NULL,
    "klucz" TEXT NOT NULL,
    "plikId" TEXT NOT NULL,
    "dodal" TEXT NOT NULL,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DokumentWniosku_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Opinia" (
    "id" TEXT NOT NULL,
    "zapytanieId" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "ocena" INTEGER NOT NULL,
    "komentarz" TEXT,
    "status" "StatusOpinii" NOT NULL DEFAULT 'OCZEKUJE',
    "moderowal" TEXT,
    "moderowano" TIMESTAMP(3),
    "powodOdrzucenia" TEXT,
    "odpowiedz" TEXT,
    "odpowiedziano" TIMESTAMP(3),
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Opinia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WniosekFinansowania" (
    "id" TEXT NOT NULL,
    "zapytanieId" TEXT NOT NULL,
    "partner" TEXT NOT NULL,
    "kwotaGrosze" INTEGER NOT NULL,
    "okresMies" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "idPartnera" TEXT,
    "odpowiedz" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WniosekFinansowania_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ZdarzenieSciezki" (
    "id" TEXT NOT NULL,
    "etap" "EtapSciezki" NOT NULL,
    "kategoria" TEXT,
    "wojewodztwo" TEXT,
    "kiedy" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ZdarzenieSciezki_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Instalacja_zapytanieId_key" ON "Instalacja"("zapytanieId");

-- CreateIndex
CREATE INDEX "Instalacja_instalatorId_idx" ON "Instalacja"("instalatorId");

-- CreateIndex
CREATE UNIQUE INDEX "PrzypomnieniePrzegladu_instalacjaId_terminPrzegladu_numer_key" ON "PrzypomnieniePrzegladu"("instalacjaId", "terminPrzegladu", "numer");

-- CreateIndex
CREATE INDEX "ZapytanieSerwisowe_instalatorId_status_idx" ON "ZapytanieSerwisowe"("instalatorId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ZapytanieSerwisowe_instalacjaId_terminPrzegladu_key" ON "ZapytanieSerwisowe"("instalacjaId", "terminPrzegladu");

-- CreateIndex
CREATE UNIQUE INDEX "WniosekDotacji_zapytanieId_key" ON "WniosekDotacji"("zapytanieId");

-- CreateIndex
CREATE UNIQUE INDEX "DokumentWniosku_plikId_key" ON "DokumentWniosku"("plikId");

-- CreateIndex
CREATE INDEX "DokumentWniosku_wniosekId_idx" ON "DokumentWniosku"("wniosekId");

-- CreateIndex
CREATE UNIQUE INDEX "Opinia_zapytanieId_key" ON "Opinia"("zapytanieId");

-- CreateIndex
CREATE INDEX "Opinia_instalatorId_status_idx" ON "Opinia"("instalatorId", "status");

-- CreateIndex
CREATE INDEX "WniosekFinansowania_zapytanieId_idx" ON "WniosekFinansowania"("zapytanieId");

-- CreateIndex
CREATE INDEX "ZdarzenieSciezki_etap_kiedy_idx" ON "ZdarzenieSciezki"("etap", "kiedy");

-- AddForeignKey
ALTER TABLE "Instalacja" ADD CONSTRAINT "Instalacja_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Instalacja" ADD CONSTRAINT "Instalacja_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrzypomnieniePrzegladu" ADD CONSTRAINT "PrzypomnieniePrzegladu_instalacjaId_fkey" FOREIGN KEY ("instalacjaId") REFERENCES "Instalacja"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZapytanieSerwisowe" ADD CONSTRAINT "ZapytanieSerwisowe_instalacjaId_fkey" FOREIGN KEY ("instalacjaId") REFERENCES "Instalacja"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZapytanieSerwisowe" ADD CONSTRAINT "ZapytanieSerwisowe_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WniosekDotacji" ADD CONSTRAINT "WniosekDotacji_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DokumentWniosku" ADD CONSTRAINT "DokumentWniosku_wniosekId_fkey" FOREIGN KEY ("wniosekId") REFERENCES "WniosekDotacji"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DokumentWniosku" ADD CONSTRAINT "DokumentWniosku_plikId_fkey" FOREIGN KEY ("plikId") REFERENCES "Plik"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Opinia" ADD CONSTRAINT "Opinia_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Opinia" ADD CONSTRAINT "Opinia_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WniosekFinansowania" ADD CONSTRAINT "WniosekFinansowania_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

