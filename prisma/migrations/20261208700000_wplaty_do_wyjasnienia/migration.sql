-- CreateEnum
CREATE TYPE "StatusWplatyDoWyjasnienia" AS ENUM ('DO_WYJASNIENIA', 'ZWROCONA', 'WYJASNIONA');

-- CreateTable
CREATE TABLE "WplataDoWyjasnienia" (
    "id" TEXT NOT NULL,
    "platnoscId" TEXT NOT NULL,
    "zamowienieId" TEXT NOT NULL,
    "kwotaGrosze" INTEGER NOT NULL,
    "zewnetrzneId" TEXT,
    "zdarzenieId" TEXT,
    "status" "StatusWplatyDoWyjasnienia" NOT NULL DEFAULT 'DO_WYJASNIENIA',
    "powod" TEXT NOT NULL,
    "kto" TEXT NOT NULL,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rozpatrzono" TIMESTAMP(3),
    "rozpatrzyl" TEXT,

    CONSTRAINT "WplataDoWyjasnienia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WplataDoWyjasnienia_platnoscId_key" ON "WplataDoWyjasnienia"("platnoscId");

-- CreateIndex
CREATE INDEX "WplataDoWyjasnienia_status_utworzono_idx" ON "WplataDoWyjasnienia"("status", "utworzono");

-- AddForeignKey
ALTER TABLE "WplataDoWyjasnienia" ADD CONSTRAINT "WplataDoWyjasnienia_zamowienieId_fkey" FOREIGN KEY ("zamowienieId") REFERENCES "ZamowienieKlienta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

