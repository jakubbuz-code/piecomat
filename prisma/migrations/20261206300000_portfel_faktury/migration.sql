-- CreateEnum
CREATE TYPE "RodzajWpisuPortfela" AS ENUM ('DOLADOWANIE', 'OPLATA_ZAPYTANIE', 'ZWROT_ZAPYTANIE', 'KOREKTA');

-- CreateEnum
CREATE TYPE "StatusPlatnosci" AS ENUM ('OCZEKUJE', 'OPLACONA', 'ANULOWANA');

-- CreateEnum
CREATE TYPE "StatusFaktury" AS ENUM ('ROBOCZA', 'WYSLANA', 'PRZYJETA', 'ODRZUCONA');

-- AlterTable
ALTER TABLE "Instalator" ADD COLUMN     "cenaZapytaniaGrosze" INTEGER;

-- CreateTable
CREATE TABLE "WpisPortfela" (
    "id" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "rodzaj" "RodzajWpisuPortfela" NOT NULL,
    "kwotaGrosze" INTEGER NOT NULL,
    "saldoPoGrosze" INTEGER NOT NULL,
    "kluczIdempotencji" TEXT NOT NULL,
    "zapytanieId" TEXT,
    "zgloszenieId" TEXT,
    "platnoscId" TEXT,
    "opis" TEXT,
    "uzasadnienie" TEXT,
    "kto" TEXT NOT NULL,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "WpisPortfela_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatnoscPortfela" (
    "id" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "kwotaGrosze" INTEGER NOT NULL,
    "status" "StatusPlatnosci" NOT NULL DEFAULT 'OCZEKUJE',
    "operator" TEXT NOT NULL,
    "testowa" BOOLEAN NOT NULL DEFAULT true,
    "zewnetrzneId" TEXT,
    "kto" TEXT NOT NULL,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "oplacono" TIMESTAMP(3),

    CONSTRAINT "PlatnoscPortfela_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Faktura" (
    "id" TEXT NOT NULL,
    "numer" TEXT,
    "status" "StatusFaktury" NOT NULL DEFAULT 'ROBOCZA',
    "rodzaj" TEXT NOT NULL,
    "instalatorId" TEXT,
    "platnoscId" TEXT,
    "sprzedawca" JSONB NOT NULL,
    "nabywca" JSONB NOT NULL,
    "pozycje" JSONB NOT NULL,
    "stawkaVatProc" INTEGER NOT NULL,
    "nettoGrosze" INTEGER NOT NULL,
    "vatGrosze" INTEGER NOT NULL,
    "bruttoGrosze" INTEGER NOT NULL,
    "dataWystawienia" TIMESTAMP(3),
    "numerReferencyjnyKsef" TEXT,
    "numerKsef" TEXT,
    "komunikatKsef" TEXT,
    "srodowiskoKsef" TEXT,
    "wyslano" TIMESTAMP(3),
    "rozstrzygnieto" TIMESTAMP(3),
    "utworzyl" TEXT NOT NULL,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMP(3) NOT NULL,
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Faktura_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LicznikFaktur" (
    "rok" INTEGER NOT NULL,
    "ostatni" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "LicznikFaktur_pkey" PRIMARY KEY ("rok")
);

-- CreateIndex
CREATE UNIQUE INDEX "WpisPortfela_kluczIdempotencji_key" ON "WpisPortfela"("kluczIdempotencji");

-- CreateIndex
CREATE INDEX "WpisPortfela_instalatorId_utworzono_idx" ON "WpisPortfela"("instalatorId", "utworzono");

-- CreateIndex
CREATE INDEX "WpisPortfela_zapytanieId_idx" ON "WpisPortfela"("zapytanieId");

-- CreateIndex
CREATE INDEX "PlatnoscPortfela_instalatorId_utworzono_idx" ON "PlatnoscPortfela"("instalatorId", "utworzono");

-- CreateIndex
CREATE UNIQUE INDEX "Faktura_numer_key" ON "Faktura"("numer");

-- CreateIndex
CREATE UNIQUE INDEX "Faktura_platnoscId_key" ON "Faktura"("platnoscId");

-- CreateIndex
CREATE INDEX "Faktura_status_idx" ON "Faktura"("status");

-- CreateIndex
CREATE INDEX "Faktura_instalatorId_idx" ON "Faktura"("instalatorId");

-- AddForeignKey
ALTER TABLE "WpisPortfela" ADD CONSTRAINT "WpisPortfela_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatnoscPortfela" ADD CONSTRAINT "PlatnoscPortfela_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Faktura" ADD CONSTRAINT "Faktura_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Faktura" ADD CONSTRAINT "Faktura_platnoscId_fkey" FOREIGN KEY ("platnoscId") REFERENCES "PlatnoscPortfela"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Kwoty: wpis portfela nie może być zerowy, płatność i faktura muszą być dodatnie.
ALTER TABLE "WpisPortfela" ADD CONSTRAINT "WpisPortfela_kwota_niezerowa" CHECK ("kwotaGrosze" <> 0);
ALTER TABLE "PlatnoscPortfela" ADD CONSTRAINT "PlatnoscPortfela_kwota_dodatnia" CHECK ("kwotaGrosze" > 0);
ALTER TABLE "Faktura" ADD CONSTRAINT "Faktura_kwoty" CHECK ("bruttoGrosze" > 0 AND "nettoGrosze" + "vatGrosze" = "bruttoGrosze");

-- Księga portfela jest niezmienialna: poprawki tylko nowym wpisem (korekta nadzoru).
CREATE FUNCTION wpis_portfela_niezmienialny() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Wpis portfela jest niezmienialny – zapisz korektę jako nowy wpis.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "WpisPortfela_niezmienialny"
  BEFORE UPDATE OR DELETE ON "WpisPortfela"
  FOR EACH ROW EXECUTE FUNCTION wpis_portfela_niezmienialny();
