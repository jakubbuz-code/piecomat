-- Kolejność zapisu stawek: rozstrzyga remis przy tej samej obowiazujeOd (deterministycznie, rosnąco).
CREATE SEQUENCE "StawkaPrac_nr_seq";
ALTER TABLE "StawkaPrac" ADD COLUMN "nr" INTEGER;

-- Istniejące wiersze numerujemy w dotychczasowej kolejności (obowiazujeOd, id).
UPDATE "StawkaPrac" s SET "nr" = n.rn
FROM (SELECT "id", row_number() OVER (ORDER BY "obowiazujeOd", "id") AS rn FROM "StawkaPrac") n
WHERE s."id" = n."id";
SELECT setval('"StawkaPrac_nr_seq"', COALESCE((SELECT MAX("nr") FROM "StawkaPrac"), 0) + 1, false);

ALTER TABLE "StawkaPrac" ALTER COLUMN "nr" SET DEFAULT nextval('"StawkaPrac_nr_seq"');
ALTER TABLE "StawkaPrac" ALTER COLUMN "nr" SET NOT NULL;
ALTER SEQUENCE "StawkaPrac_nr_seq" OWNED BY "StawkaPrac"."nr";

-- CreateIndex
CREATE UNIQUE INDEX "StawkaPrac_nr_key" ON "StawkaPrac"("nr");
