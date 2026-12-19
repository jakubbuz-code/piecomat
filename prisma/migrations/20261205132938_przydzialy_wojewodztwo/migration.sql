-- CreateIndex
CREATE INDEX "Przydzial_wojewodztwoId_idx" ON "Przydzial"("wojewodztwoId");

-- AddForeignKey
ALTER TABLE "Przydzial" ADD CONSTRAINT "Przydzial_wojewodztwoId_fkey" FOREIGN KEY ("wojewodztwoId") REFERENCES "Wojewodztwo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
