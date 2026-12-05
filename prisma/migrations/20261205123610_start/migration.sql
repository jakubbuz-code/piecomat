-- CreateEnum
CREATE TYPE "Rola" AS ENUM ('ADMIN', 'NADZOR', 'INSTALATOR');

-- CreateEnum
CREATE TYPE "StatusWeryfikacji" AS ENUM ('DO_WERYFIKACJI', 'ZWERYFIKOWANE', 'ODRZUCONE');

-- CreateEnum
CREATE TYPE "PoziomKategorii" AS ENUM ('A', 'B');

-- CreateEnum
CREATE TYPE "KlasaSprzetu" AS ENUM ('PREMIUM', 'SREDNIA', 'BUDZET');

-- CreateEnum
CREATE TYPE "TakNieNieznane" AS ENUM ('TAK', 'NIE', 'NIEZNANE');

-- CreateEnum
CREATE TYPE "StatusLicencji" AS ENUM ('ZIELONY', 'ZOLTY', 'CZERWONY');

-- CreateEnum
CREATE TYPE "PoziomWymogu" AS ENUM ('MUSI', 'POWINNO', 'NIE_DOTYCZY', 'DO_WERYFIKACJI');

-- CreateEnum
CREATE TYPE "StatusZapytania" AS ENUM ('NOWE', 'DO_RECZNEGO_PRZYDZIALU', 'PRZYDZIELONE', 'PRZYJETE', 'ODRZUCONE', 'KONTAKT', 'OGLEDZINY', 'OFERTA', 'MONTAZ', 'WYGRANA', 'PRZEGRANA', 'WYGASLE');

-- CreateEnum
CREATE TYPE "StatusDostarczenia" AS ENUM ('W_KOLEJCE', 'DOSTARCZONE', 'BLAD', 'PONAWIANE', 'MAIL_AWARYJNY');

-- CreateTable
CREATE TABLE "Uzytkownik" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "imie" TEXT,
    "rola" "Rola" NOT NULL,
    "hasloHash" TEXT,
    "totpSekret" TEXT,
    "instalatorId" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Uzytkownik_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LogAudytu" (
    "id" TEXT NOT NULL,
    "uzytkownikId" TEXT,
    "akcja" TEXT NOT NULL,
    "obiekt" TEXT NOT NULL,
    "obiektId" TEXT,
    "zmiany" JSONB,
    "kiedy" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LogAudytu_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Wojewodztwo" (
    "id" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,

    CONSTRAINT "Wojewodztwo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Powiat" (
    "id" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,
    "wojewodztwoId" TEXT NOT NULL,

    CONSTRAINT "Powiat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Gmina" (
    "id" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,
    "powiatId" TEXT NOT NULL,
    "strefaKlimatyczna" INTEGER,

    CONSTRAINT "Gmina_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KodPocztowy" (
    "kod" TEXT NOT NULL,
    "gminaId" TEXT NOT NULL,

    CONSTRAINT "KodPocztowy_pkey" PRIMARY KEY ("kod")
);

-- CreateTable
CREATE TABLE "Kategoria" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,
    "rodzicId" TEXT,
    "poziom" "PoziomKategorii" NOT NULL DEFAULT 'B',
    "sprzedazBezMontazu" BOOLEAN NOT NULL DEFAULT false,
    "kolejnosc" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Kategoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DefinicjaAtrybutu" (
    "id" TEXT NOT NULL,
    "kategoriaId" TEXT NOT NULL,
    "klucz" TEXT NOT NULL,
    "etykieta" TEXT NOT NULL,
    "jednostka" TEXT,
    "typ" TEXT NOT NULL,
    "opcje" JSONB,
    "porownywalny" BOOLEAN NOT NULL DEFAULT true,
    "kierunek" TEXT,

    CONSTRAINT "DefinicjaAtrybutu_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Producent" (
    "id" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,
    "strona" TEXT,
    "licencjaZdjec" "StatusLicencji" NOT NULL DEFAULT 'CZERWONY',
    "licencjaSchematow" "StatusLicencji" NOT NULL DEFAULT 'CZERWONY',
    "notatkaZgody" TEXT,

    CONSTRAINT "Producent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Produkt" (
    "id" TEXT NOT NULL,
    "producentId" TEXT NOT NULL,
    "kategoriaId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "jestOsprzetem" BOOLEAN NOT NULL DEFAULT false,
    "klasa" "KlasaSprzetu",
    "mocNominalnaKw" DECIMAL(65,30),
    "mocMinKw" DECIMAL(65,30),
    "mocMaxKw" DECIMAL(65,30),
    "gwarancjaLata" INTEGER,
    "wymaganiaGwarancji" TEXT,
    "wymiary" TEXT,
    "wagaKg" DECIMAL(65,30),
    "zasilanie" TEXT,
    "wymaga3Faz" "TakNieNieznane" NOT NULL DEFAULT 'NIEZNANE',
    "klasaEnergetyczna" TEXT,
    "ekoprojekt" "TakNieNieznane" NOT NULL DEFAULT 'NIEZNANE',
    "listaZum" "TakNieNieznane" NOT NULL DEFAULT 'NIEZNANE',
    "listaZumSprawdzono" TIMESTAMP(3),
    "atrybuty" JSONB,
    "opis" TEXT,
    "zalety" TEXT[],
    "wady" TEXT[],
    "sourceUrl" TEXT,
    "status" "StatusWeryfikacji" NOT NULL DEFAULT 'DO_WERYFIKACJI',
    "zweryfikowano" TIMESTAMP(3),
    "zweryfikowal" TEXT,
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Produkt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dokument" (
    "id" TEXT NOT NULL,
    "produktId" TEXT NOT NULL,
    "rodzaj" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "data" TIMESTAMP(3),
    "pobrano" TIMESTAMP(3),

    CONSTRAINT "Dokument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WymaganieKominowe" (
    "id" TEXT NOT NULL,
    "produktId" TEXT NOT NULL,
    "klucz" TEXT NOT NULL,
    "wartosc" TEXT,
    "jednostka" TEXT,
    "poziom" "PoziomWymogu" NOT NULL DEFAULT 'DO_WERYFIKACJI',
    "sourceUrl" TEXT,
    "stronaDokumentu" INTEGER,
    "dataZrodla" TIMESTAMP(3),
    "status" "StatusWeryfikacji" NOT NULL DEFAULT 'DO_WERYFIKACJI',

    CONSTRAINT "WymaganieKominowe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Grafika" (
    "id" TEXT NOT NULL,
    "produktId" TEXT,
    "url" TEXT NOT NULL,
    "wlasciciel" TEXT,
    "licencja" "StatusLicencji" NOT NULL DEFAULT 'CZERWONY',
    "notatka" TEXT,
    "data" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Grafika_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cena" (
    "id" TEXT NOT NULL,
    "produktId" TEXT NOT NULL,
    "zakupNetto" DECIMAL(65,30),
    "sprzedazBrutto" DECIMAL(65,30),
    "zrodlo" TEXT NOT NULL,
    "obowiazujeOd" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cena_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PozycjaPrac" (
    "id" TEXT NOT NULL,
    "klucz" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,
    "jednostka" TEXT NOT NULL,

    CONSTRAINT "PozycjaPrac_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StawkaPrac" (
    "id" TEXT NOT NULL,
    "pozycjaId" TEXT NOT NULL,
    "instalatorId" TEXT,
    "wojewodztwoId" TEXT,
    "powiatId" TEXT,
    "kwotaNetto" DECIMAL(65,30),
    "obowiazujeOd" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmienil" TEXT,

    CONSTRAINT "StawkaPrac_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegulaDotacji" (
    "id" TEXT NOT NULL,
    "wersja" INTEGER NOT NULL,
    "program" TEXT NOT NULL DEFAULT 'Czyste Powietrze',
    "dane" JSONB NOT NULL,
    "obowiazujeOd" TIMESTAMP(3),
    "obowiazujeDo" TIMESTAMP(3),
    "zatwierdzil" TEXT,

    CONSTRAINT "RegulaDotacji_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegulaAntysmogowa" (
    "id" TEXT NOT NULL,
    "wojewodztwoId" TEXT NOT NULL,
    "gminaId" TEXT,
    "tresc" JSONB NOT NULL,
    "obowiazujeOd" TIMESTAMP(3),
    "obowiazujeDo" TIMESTAMP(3),

    CONSTRAINT "RegulaAntysmogowa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Konfiguracja" (
    "klucz" TEXT NOT NULL,
    "wartosc" JSONB NOT NULL,
    "zatwierdzil" TEXT,
    "zmieniono" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Konfiguracja_pkey" PRIMARY KEY ("klucz")
);

-- CreateTable
CREATE TABLE "Instalator" (
    "id" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,
    "nip" TEXT NOT NULL,
    "aktywny" BOOLEAN NOT NULL DEFAULT false,
    "wstrzymany" BOOLEAN NOT NULL DEFAULT false,
    "kategorie" TEXT[],
    "osobaKontaktowa" TEXT,
    "telefon" TEXT,
    "email" TEXT,
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Instalator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ObszarDzialania" (
    "id" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "wojewodztwoId" TEXT NOT NULL,
    "powiatId" TEXT,

    CONSTRAINT "ObszarDzialania_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Przydzial" (
    "id" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "wojewodztwoId" TEXT NOT NULL,
    "powiatId" TEXT,
    "kolejnosc" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Przydzial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PolaczenieCrm" (
    "id" TEXT NOT NULL,
    "instalatorId" TEXT,
    "rodzaj" TEXT NOT NULL,
    "konfiguracja" JSONB NOT NULL,
    "aktywne" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "PolaczenieCrm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Zapytanie" (
    "id" TEXT NOT NULL,
    "numer" TEXT NOT NULL,
    "status" "StatusZapytania" NOT NULL DEFAULT 'NOWE',
    "imie" TEXT NOT NULL,
    "telefon" TEXT NOT NULL,
    "email" TEXT,
    "kodPocztowy" TEXT NOT NULL,
    "gminaId" TEXT,
    "daneDomu" JSONB NOT NULL,
    "wynikDoboru" JSONB,
    "zestaw" JSONB,
    "bom" JSONB,
    "wycena" JSONB,
    "zrodlo" JSONB,
    "instalatorId" TEXT,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Zapytanie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dostarczenie" (
    "id" TEXT NOT NULL,
    "zapytanieId" TEXT NOT NULL,
    "kanal" TEXT NOT NULL,
    "status" "StatusDostarczenia" NOT NULL DEFAULT 'W_KOLEJCE',
    "proby" INTEGER NOT NULL DEFAULT 0,
    "kluczIdempotencji" TEXT NOT NULL,
    "odpowiedz" TEXT,
    "kiedy" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Dostarczenie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Zgoda" (
    "id" TEXT NOT NULL,
    "zapytanieId" TEXT NOT NULL,
    "rodzaj" TEXT NOT NULL,
    "wersjaTresci" INTEGER NOT NULL,
    "udzielona" BOOLEAN NOT NULL,
    "ip" TEXT,
    "formularz" TEXT NOT NULL,
    "kiedy" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Zgoda_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Uzytkownik_email_key" ON "Uzytkownik"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Kategoria_slug_key" ON "Kategoria"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "DefinicjaAtrybutu_kategoriaId_klucz_key" ON "DefinicjaAtrybutu"("kategoriaId", "klucz");

-- CreateIndex
CREATE UNIQUE INDEX "Producent_nazwa_key" ON "Producent"("nazwa");

-- CreateIndex
CREATE UNIQUE INDEX "Produkt_slug_key" ON "Produkt"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "PozycjaPrac_klucz_key" ON "PozycjaPrac"("klucz");

-- CreateIndex
CREATE UNIQUE INDEX "Instalator_nip_key" ON "Instalator"("nip");

-- CreateIndex
CREATE UNIQUE INDEX "Zapytanie_numer_key" ON "Zapytanie"("numer");

-- CreateIndex
CREATE UNIQUE INDEX "Dostarczenie_kluczIdempotencji_key" ON "Dostarczenie"("kluczIdempotencji");

-- AddForeignKey
ALTER TABLE "Uzytkownik" ADD CONSTRAINT "Uzytkownik_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogAudytu" ADD CONSTRAINT "LogAudytu_uzytkownikId_fkey" FOREIGN KEY ("uzytkownikId") REFERENCES "Uzytkownik"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Powiat" ADD CONSTRAINT "Powiat_wojewodztwoId_fkey" FOREIGN KEY ("wojewodztwoId") REFERENCES "Wojewodztwo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Gmina" ADD CONSTRAINT "Gmina_powiatId_fkey" FOREIGN KEY ("powiatId") REFERENCES "Powiat"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Kategoria" ADD CONSTRAINT "Kategoria_rodzicId_fkey" FOREIGN KEY ("rodzicId") REFERENCES "Kategoria"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DefinicjaAtrybutu" ADD CONSTRAINT "DefinicjaAtrybutu_kategoriaId_fkey" FOREIGN KEY ("kategoriaId") REFERENCES "Kategoria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Produkt" ADD CONSTRAINT "Produkt_producentId_fkey" FOREIGN KEY ("producentId") REFERENCES "Producent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Produkt" ADD CONSTRAINT "Produkt_kategoriaId_fkey" FOREIGN KEY ("kategoriaId") REFERENCES "Kategoria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_produktId_fkey" FOREIGN KEY ("produktId") REFERENCES "Produkt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WymaganieKominowe" ADD CONSTRAINT "WymaganieKominowe_produktId_fkey" FOREIGN KEY ("produktId") REFERENCES "Produkt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Grafika" ADD CONSTRAINT "Grafika_produktId_fkey" FOREIGN KEY ("produktId") REFERENCES "Produkt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cena" ADD CONSTRAINT "Cena_produktId_fkey" FOREIGN KEY ("produktId") REFERENCES "Produkt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObszarDzialania" ADD CONSTRAINT "ObszarDzialania_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Przydzial" ADD CONSTRAINT "Przydzial_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolaczenieCrm" ADD CONSTRAINT "PolaczenieCrm_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Zapytanie" ADD CONSTRAINT "Zapytanie_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dostarczenie" ADD CONSTRAINT "Dostarczenie_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Zgoda" ADD CONSTRAINT "Zgoda_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
