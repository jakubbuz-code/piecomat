-- AlterEnum
ALTER TYPE "StatusZapytania" ADD VALUE 'OCZEKUJE_NA_SMS';

-- AlterTable
ALTER TABLE "Zapytanie" ADD COLUMN     "ip" TEXT,
ADD COLUMN     "ryzyko" JSONB;

-- CreateTable
CREATE TABLE "KodSms" (
    "id" TEXT NOT NULL,
    "zapytanieId" TEXT NOT NULL,
    "skrot" TEXT NOT NULL,
    "proby" INTEGER NOT NULL DEFAULT 0,
    "wygasa" TIMESTAMP(3) NOT NULL,
    "wyslano" INTEGER NOT NULL DEFAULT 1,
    "potwierdzono" TIMESTAMP(3),

    CONSTRAINT "KodSms_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "KodSms_zapytanieId_key" ON "KodSms"("zapytanieId");

-- AddForeignKey
ALTER TABLE "KodSms" ADD CONSTRAINT "KodSms_zapytanieId_fkey" FOREIGN KEY ("zapytanieId") REFERENCES "Zapytanie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
