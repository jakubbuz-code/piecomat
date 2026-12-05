-- CreateEnum
CREATE TYPE "StatusKontaInstalatora" AS ENUM ('ZGLOSZONY', 'AKTYWNY', 'ODRZUCONY', 'ZAWIESZONY');

-- CreateEnum
CREATE TYPE "StatusKonfiguracji" AS ENUM ('NIEZWERYFIKOWANA', 'ZATWIERDZONA', 'POPRAWIONA', 'OGLEDZINY');

-- DropForeignKey
ALTER TABLE "Zgoda" DROP CONSTRAINT "Zgoda_zapytanieId_fkey";

-- AlterTable
ALTER TABLE "Instalator" ADD COLUMN     "adres" TEXT,
ADD COLUMN     "ipZgloszenia" TEXT,
ADD COLUMN     "nipSprawdzil" TEXT,
ADD COLUMN     "nipSprawdzono" TIMESTAMP(3),
ADD COLUMN     "notatkaWeryfikacji" TEXT,
ADD COLUMN     "obszarUwagi" TEXT,
ADD COLUMN     "odbiorZgloszony" TEXT,
ADD COLUMN     "powodOdrzucenia" TEXT,
ADD COLUMN     "statusKonta" "StatusKontaInstalatora" NOT NULL DEFAULT 'ZGLOSZONY',
ADD COLUMN     "umowaZaakceptowano" TIMESTAMP(3),
ADD COLUMN     "zgloszono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
-- Istniejące firmy: aktywne zostają aktywne; wstrzymane flagą aktywny=false traktujemy jak zgłoszone do weryfikacji.
UPDATE "Instalator" SET "statusKonta" = 'AKTYWNY' WHERE "aktywny" = true;


-- AlterTable
ALTER TABLE "Zapytanie" ADD COLUMN     "konfiguracjaStatus" "StatusKonfiguracji" NOT NULL DEFAULT 'NIEZWERYFIKOWANA',
ADD COLUMN     "konfiguracjaUwagi" TEXT;

-- AlterTable
ALTER TABLE "Zgoda" ADD COLUMN     "odbiorcaPoradnikaId" TEXT,
ALTER COLUMN "zapytanieId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "TokenJednorazowy" (
    "id" TEXT NOT NULL,
    "uzytkownikId" TEXT NOT NULL,
    "cel" TEXT NOT NULL,
    "skrot" TEXT NOT NULL,
    "wygasa" TIMESTAMP(3) NOT NULL,
    "uzyto" TIMESTAMP(3),
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TokenJednorazowy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plik" (
    "id" TEXT NOT NULL,
    "zapytanieId" TEXT,
    "instalatorId" TEXT,
    "rodzaj" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,
    "typ" TEXT NOT NULL,
    "rozmiar" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "klucz" TEXT NOT NULL,
    "status" "StatusLicencji" NOT NULL DEFAULT 'ZOLTY',
    "sprawdzil" TEXT,
    "sprawdzono" TIMESTAMP(3),
    "notatka" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usunieto" TIMESTAMP(3),

    CONSTRAINT "Plik_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Certyfikat" (
    "id" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "rodzaj" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,
    "wazneDo" TIMESTAMP(3),
    "plikId" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Certyfikat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WiadomoscEmail" (
    "id" TEXT NOT NULL,
    "do" TEXT NOT NULL,
    "temat" TEXT NOT NULL,
    "tresc" TEXT NOT NULL,
    "szablon" TEXT NOT NULL,
    "zalaczniki" JSONB,
    "dostawca" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "odpowiedz" TEXT,
    "zapytanieId" TEXT,
    "instalatorId" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WiadomoscEmail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OdbiorcaPoradnika" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "ip" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "wyslano" TIMESTAMP(3),
    "zanonimizowano" TIMESTAMP(3),

    CONSTRAINT "OdbiorcaPoradnika_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TokenJednorazowy_skrot_key" ON "TokenJednorazowy"("skrot");

-- CreateIndex
CREATE INDEX "TokenJednorazowy_uzytkownikId_cel_idx" ON "TokenJednorazowy"("uzytkownikId", "cel");

-- CreateIndex
CREATE UNIQUE INDEX "Plik_klucz_key" ON "Plik"("klucz");

-- CreateIndex
CREATE INDEX "Plik_zapytanieId_idx" ON "Plik"("zapytanieId");

-- CreateIndex
CREATE INDEX "Plik_instalatorId_idx" ON "Plik"("instalatorId");

-- CreateIndex
CREATE UNIQUE INDEX "Certyfikat_plikId_key" ON "Certyfikat"("plikId");

-- CreateIndex
CREATE INDEX "Certyfikat_instalatorId_idx" ON "Certyfikat"("instalatorId");

-- CreateIndex
CREATE INDEX "Certyfikat_wazneDo_idx" ON "Certyfikat"("wazneDo");

-- CreateIndex
CREATE INDEX "WiadomoscEmail_utworzono_idx" ON "WiadomoscEmail"("utworzono");

-- CreateIndex
CREATE INDEX "WiadomoscEmail_do_idx" ON "WiadomoscEmail"("do");

-- CreateIndex
CREATE INDEX "OdbiorcaPoradnika_email_idx" ON "OdbiorcaPoradnika"("email");

-- CreateIndex
CREATE INDEX "OdbiorcaPoradnika_ip_utworzono_idx" ON "OdbiorcaPoradnika"("ip", "utworzono");

-- AddForeignKey
ALTER TABLE "TokenJednorazowy" ADD CONSTRAINT "TokenJednorazowy_uzytkownikId_fkey" FOREIGN KEY ("uzytkownikId") REFERENCES "Uzytkownik"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Zgoda" ADD CONSTRAINT "Zgoda_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Zgoda" ADD CONSTRAINT "Zgoda_odbiorcaPoradnikaId_fkey" FOREIGN KEY ("odbiorcaPoradnikaId") REFERENCES "OdbiorcaPoradnika"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Plik" ADD CONSTRAINT "Plik_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Plik" ADD CONSTRAINT "Plik_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Certyfikat" ADD CONSTRAINT "Certyfikat_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Certyfikat" ADD CONSTRAINT "Certyfikat_plikId_fkey" FOREIGN KEY ("plikId") REFERENCES "Plik"("id") ON DELETE SET NULL ON UPDATE CASCADE;

