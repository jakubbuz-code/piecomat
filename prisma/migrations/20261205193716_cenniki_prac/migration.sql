-- AlterTable
ALTER TABLE "StawkaPrac" ADD COLUMN     "demo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "doWyjasnienia" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "notatkaNadzoru" TEXT;

-- CreateIndex
CREATE INDEX "StawkaPrac_pozycjaId_instalatorId_wojewodztwoId_powiatId_ob_idx" ON "StawkaPrac"("pozycjaId", "instalatorId", "wojewodztwoId", "powiatId", "obowiazujeOd");

-- CreateIndex
CREATE INDEX "StawkaPrac_instalatorId_idx" ON "StawkaPrac"("instalatorId");

-- CreateIndex
CREATE INDEX "StawkaPrac_wojewodztwoId_idx" ON "StawkaPrac"("wojewodztwoId");

-- AddForeignKey
ALTER TABLE "StawkaPrac" ADD CONSTRAINT "StawkaPrac_pozycjaId_fkey" FOREIGN KEY ("pozycjaId") REFERENCES "PozycjaPrac"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StawkaPrac" ADD CONSTRAINT "StawkaPrac_instalatorId_fkey" FOREIGN KEY ("instalatorId") REFERENCES "Instalator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StawkaPrac" ADD CONSTRAINT "StawkaPrac_wojewodztwoId_fkey" FOREIGN KEY ("wojewodztwoId") REFERENCES "Wojewodztwo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
