-- CreateTable
CREATE TABLE "TrescPrawna" (
    "id" TEXT NOT NULL,
    "rodzaj" TEXT NOT NULL,
    "wersja" INTEGER NOT NULL,
    "tytul" TEXT NOT NULL,
    "tresc" TEXT NOT NULL,
    "obowiazujeOd" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "autor" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrescPrawna_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AkceptacjaUmowy" (
    "id" TEXT NOT NULL,
    "trescId" TEXT NOT NULL,
    "instalatorId" TEXT NOT NULL,
    "uzytkownik" TEXT,
    "ip" TEXT,
    "kiedy" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AkceptacjaUmowy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TrescPrawna_rodzaj_wersja_key" ON "TrescPrawna"("rodzaj", "wersja");

-- CreateIndex
CREATE INDEX "AkceptacjaUmowy_instalatorId_idx" ON "AkceptacjaUmowy"("instalatorId");

-- CreateIndex
CREATE UNIQUE INDEX "AkceptacjaUmowy_trescId_instalatorId_key" ON "AkceptacjaUmowy"("trescId", "instalatorId");

-- AddForeignKey
ALTER TABLE "AkceptacjaUmowy" ADD CONSTRAINT "AkceptacjaUmowy_trescId_fkey" FOREIGN KEY ("trescId") REFERENCES "TrescPrawna"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AkceptacjaUmowy" ADD CONSTRAINT "AkceptacjaUmowy_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

