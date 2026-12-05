-- Decyzja właściciela: stawki prac montażowych są brutto (klienci indywidualni). Zmiana nazwy bez utraty danych.
ALTER TABLE "StawkaPrac" RENAME COLUMN "kwotaNetto" TO "kwotaBrutto";
