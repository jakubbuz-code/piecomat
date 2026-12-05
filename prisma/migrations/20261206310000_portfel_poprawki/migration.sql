-- Saldo po wpisie jako BIGINT: suma wielu operacji (każda do 2 mld groszy) nie mieści się w INTEGER.
-- ALTER TABLE nie uruchamia triggerów wierszowych, więc niezmienialność księgi zostaje zachowana.
ALTER TABLE "WpisPortfela" ALTER COLUMN "saldoPoGrosze" SET DATA TYPE BIGINT;

-- Osobna numeracja faktur z płatności testowych (seria TEST) – nie zajmują numerów faktur rzeczywistych.
ALTER TABLE "LicznikFaktur" DROP CONSTRAINT "LicznikFaktur_pkey";
ALTER TABLE "LicznikFaktur" ADD COLUMN "seria" TEXT NOT NULL DEFAULT 'FV';
ALTER TABLE "LicznikFaktur" ADD CONSTRAINT "LicznikFaktur_pkey" PRIMARY KEY ("seria", "rok");

-- Księga portfela: TRUNCATE też jest zablokowany (trigger wierszowy go nie obejmuje).
CREATE TRIGGER "WpisPortfela_bez_truncate"
  BEFORE TRUNCATE ON "WpisPortfela"
  FOR EACH STATEMENT EXECUTE FUNCTION wpis_portfela_niezmienialny();
