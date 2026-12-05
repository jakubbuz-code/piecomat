-- Poprawki z recenzji fazy D: opinie z zapytań demo nie liczą się do ocen; wersja tokenu strefy klienta (unieważnienie linków po anonimizacji).
-- AlterTable
ALTER TABLE "Opinia" ADD COLUMN     "demo" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Zapytanie" ADD COLUMN     "wersjaTokenuStrefy" INTEGER NOT NULL DEFAULT 0;

