-- CreateTable
CREATE TABLE "PotwierdzenieKlienta" (
    "id" TEXT NOT NULL,
    "wynikKontaktuId" TEXT NOT NULL,
    "zapytanieId" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "rodzaj" TEXT NOT NULL,
    "tokenSkrot" TEXT NOT NULL,
    "wyslano" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "wygasa" TIMESTAMP(3) NOT NULL,
    "smsWyslano" BOOLEAN NOT NULL DEFAULT false,
    "emailWyslano" BOOLEAN NOT NULL DEFAULT false,
    "odpowiedz" TEXT,
    "odpowiedziano" TIMESTAMP(3),
    "spor" BOOLEAN NOT NULL DEFAULT false,
    "podejrzenieObejscia" BOOLEAN NOT NULL DEFAULT false,
    "oplataWstrzymana" BOOLEAN NOT NULL DEFAULT false,
    "rozpatrzono" TIMESTAMP(3),
    "rozpatrzyl" TEXT,
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PotwierdzenieKlienta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PotwierdzenieKlienta_wynikKontaktuId_key" ON "PotwierdzenieKlienta"("wynikKontaktuId");

-- CreateIndex
CREATE UNIQUE INDEX "PotwierdzenieKlienta_tokenSkrot_key" ON "PotwierdzenieKlienta"("tokenSkrot");

-- CreateIndex
CREATE INDEX "PotwierdzenieKlienta_instalatorId_odpowiedziano_idx" ON "PotwierdzenieKlienta"("instalatorId", "odpowiedziano");

-- CreateIndex
CREATE INDEX "PotwierdzenieKlienta_zapytanieId_idx" ON "PotwierdzenieKlienta"("zapytanieId");

-- AddForeignKey
ALTER TABLE "PotwierdzenieKlienta" ADD CONSTRAINT "PotwierdzenieKlienta_wynikKontaktuId_fkey" FOREIGN KEY ("wynikKontaktuId") REFERENCES "WynikKontaktu"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
