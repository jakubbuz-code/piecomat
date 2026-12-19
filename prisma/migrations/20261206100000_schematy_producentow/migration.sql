-- CreateEnum
CREATE TYPE "StatusSchematu" AS ENUM ('SZKIC', 'ZATWIERDZONY', 'WYCOFANY');

-- CreateTable
CREATE TABLE "SchematProducenta" (
    "id" TEXT NOT NULL,
    "nazwa" TEXT NOT NULL,
    "producent" TEXT NOT NULL,
    "kategorie" TEXT[],
    "produkty" TEXT[],
    "warunki" JSONB NOT NULL,
    "elementy" JSONB NOT NULL,
    "zrodloDokument" TEXT,
    "zrodloUrl" TEXT,
    "zrodloStrona" INTEGER,
    "zrodloData" TIMESTAMP(3),
    "dokumentId" TEXT,
    "licencja" "StatusLicencji" NOT NULL DEFAULT 'CZERWONY',
    "status" "StatusSchematu" NOT NULL DEFAULT 'SZKIC',
    "przygotowal" TEXT,
    "zatwierdzil" TEXT,
    "zatwierdzono" TIMESTAMP(3),
    "notatka" TEXT,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zmieniono" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchematProducenta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SchematProducenta_status_producent_idx" ON "SchematProducenta"("status", "producent");

