-- CreateEnum
CREATE TYPE "StatusPolaczenia" AS ENUM ('ZAINICJOWANE', 'DZWONI', 'ODEBRANE', 'NIEODEBRANE', 'ZAJETE', 'BLAD', 'ZAKONCZONE');

-- CreateEnum
CREATE TYPE "StatusKampanii" AS ENUM ('SZKIC', 'DO_AKCEPTACJI', 'ZAAKCEPTOWANA', 'ODRZUCONA', 'WSTRZYMANA', 'ZAKONCZONA');

-- AlterTable
ALTER TABLE "Faktura" ADD COLUMN     "kampaniaId" TEXT;

-- AlterTable
ALTER TABLE "Zapytanie" ADD COLUMN     "pierwszyKontakt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Zgoda" ADD COLUMN     "zgloszenieOfertyId" TEXT;

-- CreateTable
CREATE TABLE "PolaczenieTelefoniczne" (
    "id" TEXT NOT NULL,
    "zapytanieId" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "kierunek" TEXT NOT NULL,
    "operator" TEXT NOT NULL,
    "zewnetrzneId" TEXT NOT NULL,
    "status" "StatusPolaczenia" NOT NULL DEFAULT 'ZAINICJOWANE',
    "odebrane" BOOLEAN NOT NULL DEFAULT false,
    "rozpoczeto" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "odebrano" TIMESTAMP(3),
    "zakonczono" TIMESTAMP(3),
    "czasSekund" INTEGER,
    "nagrywane" BOOLEAN NOT NULL DEFAULT false,
    "kto" TEXT NOT NULL,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "zmieniono" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PolaczenieTelefoniczne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NumerPosredniczacy" (
    "id" TEXT NOT NULL,
    "zapytanieId" TEXT NOT NULL,
    "numer" TEXT NOT NULL,
    "operator" TEXT NOT NULL,
    "przydzielono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zwolniono" TIMESTAMP(3),
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "NumerPosredniczacy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KampaniaReklamowa" (
    "id" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,
    "reklamodawca" TEXT NOT NULL,
    "reklamodawcaNip" TEXT,
    "reklamodawcaAdres" TEXT,
    "reklamodawcaEmail" TEXT,
    "slot" TEXT NOT NULL,
    "kategorie" TEXT[],
    "wojewodztwa" TEXT[],
    "od" TIMESTAMP(3) NOT NULL,
    "do" TIMESTAMP(3) NOT NULL,
    "tytul" TEXT NOT NULL,
    "tekst" TEXT,
    "link" TEXT NOT NULL,
    "kreacjaPlikId" TEXT,
    "tekstAlternatywny" TEXT,
    "limitWyswietlen" INTEGER,
    "cenaGrosze" INTEGER,
    "status" "StatusKampanii" NOT NULL DEFAULT 'SZKIC',
    "utworzyl" TEXT NOT NULL,
    "zaakceptowal" TEXT,
    "zaakceptowano" TIMESTAMP(3),
    "powodOdrzucenia" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMP(3) NOT NULL,
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "KampaniaReklamowa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StatystykaKampanii" (
    "kampaniaId" TEXT NOT NULL,
    "dzien" DATE NOT NULL,
    "wyswietlenia" INTEGER NOT NULL DEFAULT 0,
    "klikniecia" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "StatystykaKampanii_pkey" PRIMARY KEY ("kampaniaId","dzien")
);

-- CreateTable
CREATE TABLE "KategoriaOferty" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,
    "opis" TEXT,
    "partner" TEXT,
    "kanal" TEXT NOT NULL,
    "adres" TEXT,
    "sekret" TEXT,
    "pokazPrzyKategoriach" TEXT[],
    "pokazGdyBrakOcieplenia" BOOLEAN NOT NULL DEFAULT false,
    "aktywna" BOOLEAN NOT NULL DEFAULT false,
    "kolejnosc" INTEGER NOT NULL DEFAULT 0,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KategoriaOferty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ZgloszenieOferty" (
    "id" TEXT NOT NULL,
    "kategoriaId" TEXT NOT NULL,
    "zapytanieId" TEXT,
    "imie" TEXT NOT NULL,
    "telefon" TEXT NOT NULL,
    "email" TEXT,
    "kodPocztowy" TEXT,
    "kontekst" JSONB,
    "kanal" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "odpowiedz" TEXT,
    "ip" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zanonimizowano" TIMESTAMP(3),
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ZgloszenieOferty_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PolaczenieTelefoniczne_zewnetrzneId_key" ON "PolaczenieTelefoniczne"("zewnetrzneId");

-- CreateIndex
CREATE INDEX "PolaczenieTelefoniczne_zapytanieId_rozpoczeto_idx" ON "PolaczenieTelefoniczne"("zapytanieId", "rozpoczeto");

-- CreateIndex
CREATE INDEX "PolaczenieTelefoniczne_instalatorId_rozpoczeto_idx" ON "PolaczenieTelefoniczne"("instalatorId", "rozpoczeto");

-- CreateIndex
CREATE UNIQUE INDEX "NumerPosredniczacy_zapytanieId_key" ON "NumerPosredniczacy"("zapytanieId");

-- CreateIndex
CREATE INDEX "NumerPosredniczacy_numer_idx" ON "NumerPosredniczacy"("numer");

-- CreateIndex
CREATE UNIQUE INDEX "KampaniaReklamowa_kreacjaPlikId_key" ON "KampaniaReklamowa"("kreacjaPlikId");

-- CreateIndex
CREATE INDEX "KampaniaReklamowa_slot_status_idx" ON "KampaniaReklamowa"("slot", "status");

-- CreateIndex
CREATE UNIQUE INDEX "KategoriaOferty_slug_key" ON "KategoriaOferty"("slug");

-- CreateIndex
CREATE INDEX "ZgloszenieOferty_kategoriaId_utworzono_idx" ON "ZgloszenieOferty"("kategoriaId", "utworzono");

-- CreateIndex
CREATE INDEX "ZgloszenieOferty_ip_utworzono_idx" ON "ZgloszenieOferty"("ip", "utworzono");

-- CreateIndex
CREATE INDEX "Faktura_kampaniaId_idx" ON "Faktura"("kampaniaId");

-- AddForeignKey
ALTER TABLE "Zgoda" ADD CONSTRAINT "Zgoda_zgloszenieOfertyId_fkey" FOREIGN KEY ("zgloszenieOfertyId") REFERENCES "ZgloszenieOferty"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Faktura" ADD CONSTRAINT "Faktura_kampaniaId_fkey" FOREIGN KEY ("kampaniaId") REFERENCES "KampaniaReklamowa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolaczenieTelefoniczne" ADD CONSTRAINT "PolaczenieTelefoniczne_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolaczenieTelefoniczne" ADD CONSTRAINT "PolaczenieTelefoniczne_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NumerPosredniczacy" ADD CONSTRAINT "NumerPosredniczacy_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KampaniaReklamowa" ADD CONSTRAINT "KampaniaReklamowa_kreacjaPlikId_fkey" FOREIGN KEY ("kreacjaPlikId") REFERENCES "Plik"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StatystykaKampanii" ADD CONSTRAINT "StatystykaKampanii_kampaniaId_fkey" FOREIGN KEY ("kampaniaId") REFERENCES "KampaniaReklamowa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZgloszenieOferty" ADD CONSTRAINT "ZgloszenieOferty_kategoriaId_fkey" FOREIGN KEY ("kategoriaId") REFERENCES "KategoriaOferty"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZgloszenieOferty" ADD CONSTRAINT "ZgloszenieOferty_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE SET NULL ON UPDATE CASCADE;

