-- CreateTable
CREATE TABLE "ProsbaSprawdzeniaOferty" (
    "id" TEXT NOT NULL,
    "numer" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'nowa',
    "imie" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "telefon" TEXT,
    "kodPocztowy" TEXT,
    "daneOferty" JSONB NOT NULL,
    "listaKontrolna" JSONB NOT NULL,
    "plikKlucz" TEXT,
    "plikNazwa" TEXT,
    "plikTyp" TEXT,
    "plikRozmiar" INTEGER,
    "plikSha256" TEXT,
    "zgodaTresc" TEXT NOT NULL,
    "ip" TEXT,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "odpowiedziano" TIMESTAMP(3),
    "zanonimizowano" TIMESTAMP(3),

    CONSTRAINT "ProsbaSprawdzeniaOferty_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProsbaSprawdzeniaOferty_numer_key" ON "ProsbaSprawdzeniaOferty"("numer");

-- CreateIndex
CREATE UNIQUE INDEX "ProsbaSprawdzeniaOferty_plikKlucz_key" ON "ProsbaSprawdzeniaOferty"("plikKlucz");

-- CreateIndex
CREATE INDEX "ProsbaSprawdzeniaOferty_ip_utworzono_idx" ON "ProsbaSprawdzeniaOferty"("ip", "utworzono");

-- CreateIndex
CREATE INDEX "ProsbaSprawdzeniaOferty_status_utworzono_idx" ON "ProsbaSprawdzeniaOferty"("status", "utworzono");
