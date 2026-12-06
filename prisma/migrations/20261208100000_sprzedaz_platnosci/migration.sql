-- CreateEnum
CREATE TYPE "StatusZamowieniaKlienta" AS ENUM ('OCZEKUJE_NA_PLATNOSC', 'ZALICZKA_OPLACONA', 'OPLACONE', 'ZAMOWIONE', 'WYSLANE', 'DOSTARCZONE', 'ODSTAPIENIE', 'ZWROT', 'REKLAMACJA', 'ANULOWANE');

-- CreateEnum
CREATE TYPE "RodzajPlatnosciKlienta" AS ENUM ('ZALICZKA', 'CALOSC', 'DOPLATA');

-- CreateEnum
CREATE TYPE "RodzajWpisuSprzedazy" AS ENUM ('WPLATA', 'ZWROT');

-- AlterTable
ALTER TABLE "ZamowienieHurtowni" ADD COLUMN     "adresDostawy" JSONB,
ADD COLUMN     "zamowienieKlientaId" TEXT;

-- CreateTable
CREATE TABLE "ZamowienieKlienta" (
    "id" TEXT NOT NULL,
    "numer" TEXT NOT NULL,
    "zapytanieId" TEXT NOT NULL,
    "status" "StatusZamowieniaKlienta" NOT NULL DEFAULT 'OCZEKUJE_NA_PLATNOSC',
    "kwotaBruttoGrosze" INTEGER NOT NULL,
    "konsument" BOOLEAN NOT NULL,
    "odbiorca" TEXT,
    "ulica" TEXT,
    "kodPocztowy" TEXT,
    "miejscowosc" TEXT,
    "telefon" TEXT,
    "email" TEXT,
    "regulaminWersja" INTEGER NOT NULL,
    "regulaminZaakceptowano" TIMESTAMP(3) NOT NULL,
    "ip" TEXT,
    "dostarczono" TIMESTAMP(3),
    "odstapiono" TIMESTAMP(3),
    "historia" JSONB NOT NULL,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ZamowienieKlienta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PozycjaZamowieniaKlienta" (
    "id" TEXT NOT NULL,
    "zamowienieId" TEXT NOT NULL,
    "produktId" TEXT,
    "slug" TEXT,
    "nazwa" TEXT NOT NULL,
    "ilosc" DECIMAL(65,30) NOT NULL,
    "jednostka" TEXT NOT NULL,
    "cenaBrutto" DECIMAL(65,30) NOT NULL,
    "cenaNetto" DECIMAL(65,30),
    "vatProc" DECIMAL(65,30),
    "cenaZakupuNetto" DECIMAL(65,30),
    "zrodloCeny" TEXT NOT NULL,

    CONSTRAINT "PozycjaZamowieniaKlienta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatnoscKlienta" (
    "id" TEXT NOT NULL,
    "zamowienieId" TEXT NOT NULL,
    "rodzaj" "RodzajPlatnosciKlienta" NOT NULL,
    "kwotaGrosze" INTEGER NOT NULL,
    "status" "StatusPlatnosci" NOT NULL DEFAULT 'OCZEKUJE',
    "operator" TEXT NOT NULL,
    "testowa" BOOLEAN NOT NULL DEFAULT true,
    "zewnetrzneId" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "oplacono" TIMESTAMP(3),

    CONSTRAINT "PlatnoscKlienta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WpisSprzedazy" (
    "id" TEXT NOT NULL,
    "zamowienieId" TEXT NOT NULL,
    "rodzaj" "RodzajWpisuSprzedazy" NOT NULL,
    "kwotaGrosze" INTEGER NOT NULL,
    "kluczIdempotencji" TEXT NOT NULL,
    "platnoscId" TEXT,
    "opis" TEXT,
    "kto" TEXT NOT NULL,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "WpisSprzedazy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ZdarzenieCrm" (
    "id" TEXT NOT NULL,
    "rodzaj" TEXT NOT NULL,
    "kanal" TEXT NOT NULL,
    "zamowienieId" TEXT,
    "zapytanieId" TEXT,
    "dane" JSONB NOT NULL,
    "kluczIdempotencji" TEXT NOT NULL,
    "status" "StatusDostarczenia" NOT NULL DEFAULT 'W_KOLEJCE',
    "proby" INTEGER NOT NULL DEFAULT 0,
    "odpowiedz" TEXT,
    "nastepnaProba" TIMESTAMP(3),
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ZdarzenieCrm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegulaminSprzedazy" (
    "id" TEXT NOT NULL,
    "wersja" INTEGER NOT NULL,
    "tresc" TEXT NOT NULL,
    "szkic" BOOLEAN NOT NULL DEFAULT true,
    "utworzyl" TEXT NOT NULL,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RegulaminSprzedazy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ZamowienieKlienta_numer_key" ON "ZamowienieKlienta"("numer");

-- CreateIndex
CREATE UNIQUE INDEX "ZamowienieKlienta_zapytanieId_key" ON "ZamowienieKlienta"("zapytanieId");

-- CreateIndex
CREATE INDEX "ZamowienieKlienta_status_utworzono_idx" ON "ZamowienieKlienta"("status", "utworzono");

-- CreateIndex
CREATE UNIQUE INDEX "PlatnoscKlienta_zewnetrzneId_key" ON "PlatnoscKlienta"("zewnetrzneId");

-- CreateIndex
CREATE INDEX "PlatnoscKlienta_zamowienieId_utworzono_idx" ON "PlatnoscKlienta"("zamowienieId", "utworzono");

-- CreateIndex
CREATE UNIQUE INDEX "WpisSprzedazy_kluczIdempotencji_key" ON "WpisSprzedazy"("kluczIdempotencji");

-- CreateIndex
CREATE INDEX "WpisSprzedazy_zamowienieId_utworzono_idx" ON "WpisSprzedazy"("zamowienieId", "utworzono");

-- CreateIndex
CREATE UNIQUE INDEX "ZdarzenieCrm_kluczIdempotencji_key" ON "ZdarzenieCrm"("kluczIdempotencji");

-- CreateIndex
CREATE INDEX "ZdarzenieCrm_status_nastepnaProba_idx" ON "ZdarzenieCrm"("status", "nastepnaProba");

-- CreateIndex
CREATE INDEX "ZdarzenieCrm_zamowienieId_idx" ON "ZdarzenieCrm"("zamowienieId");

-- CreateIndex
CREATE UNIQUE INDEX "RegulaminSprzedazy_wersja_key" ON "RegulaminSprzedazy"("wersja");

-- CreateIndex
CREATE INDEX "ZamowienieHurtowni_zamowienieKlientaId_idx" ON "ZamowienieHurtowni"("zamowienieKlientaId");

-- AddForeignKey
ALTER TABLE "ZamowienieHurtowni" ADD CONSTRAINT "ZamowienieHurtowni_zamowienieKlientaId_fkey" FOREIGN KEY ("zamowienieKlientaId") REFERENCES "ZamowienieKlienta"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZamowienieKlienta" ADD CONSTRAINT "ZamowienieKlienta_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PozycjaZamowieniaKlienta" ADD CONSTRAINT "PozycjaZamowieniaKlienta_zamowienieId_fkey" FOREIGN KEY ("zamowienieId") REFERENCES "ZamowienieKlienta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatnoscKlienta" ADD CONSTRAINT "PlatnoscKlienta_zamowienieId_fkey" FOREIGN KEY ("zamowienieId") REFERENCES "ZamowienieKlienta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WpisSprzedazy" ADD CONSTRAINT "WpisSprzedazy_zamowienieId_fkey" FOREIGN KEY ("zamowienieId") REFERENCES "ZamowienieKlienta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZdarzenieCrm" ADD CONSTRAINT "ZdarzenieCrm_zamowienieId_fkey" FOREIGN KEY ("zamowienieId") REFERENCES "ZamowienieKlienta"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Numeracja zamówień klientów (ZK-RRRR-NNNNN).
CREATE SEQUENCE IF NOT EXISTS zamowienie_klienta_numer_seq START 1;

-- Księga płatności klienta: wpisy niezmienialne (korekta = nowy wpis).
CREATE FUNCTION wpis_sprzedazy_niezmienialny() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Wpis księgi sprzedaży jest niezmienialny – zapisz korektę jako nowy wpis.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "WpisSprzedazy_niezmienialny"
  BEFORE UPDATE OR DELETE ON "WpisSprzedazy"
  FOR EACH ROW EXECUTE FUNCTION wpis_sprzedazy_niezmienialny();
