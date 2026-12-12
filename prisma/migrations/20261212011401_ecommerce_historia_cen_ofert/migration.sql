-- CreateTable
CREATE TABLE "CenaOfertDzienna" (
    "id" TEXT NOT NULL,
    "produktId" TEXT NOT NULL,
    "dzien" DATE NOT NULL,
    "najnizsza" DECIMAL(65,30) NOT NULL,
    "liczbaSklepow" INTEGER NOT NULL,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "aktualizacja" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CenaOfertDzienna_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CenaOfertDzienna_produktId_dzien_key" ON "CenaOfertDzienna"("produktId", "dzien");
