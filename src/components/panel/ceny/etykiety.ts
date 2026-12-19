export const ETYKIETY_IMPORTU: Record<"PODGLAD" | "ZATWIERDZONY" | "ODRZUCONY", string> = {
  PODGLAD: "podgląd – czeka na zatwierdzenie",
  ZATWIERDZONY: "zatwierdzony",
  ODRZUCONY: "odrzucony",
};

export const SPOSOBY_DOPASOWANIA: Record<"ean" | "kod" | "reczne", string> = { ean: "EAN", kod: "kod producenta", reczne: "ręcznie" };

export const KODOWANIA = [["auto", "wykryj (UTF-8 / Windows-1250)"], ["utf-8", "UTF-8"], ["windows-1250", "Windows-1250 (CP1250)"]] as const;
export const SEPARATORY = [["auto", "wykryj"], [";", "średnik ;"], [",", "przecinek ,"], ["tab", "tabulator"]] as const;
export const DZIESIETNE = [["auto", "wykryj"], [",", "przecinek (1 234,56)"], [".", "kropka (1234.56)"]] as const;
