/**
 * Jedno źródło trybu pokazowego (AUD-031/032/068): dane, odznaki, konta i trasy demo TYLKO przy DEMO_MODE=true.
 * Sama dostępność bazy (bazaDostepna) nie jest warunkiem trybu demo – produkcja z bazą nigdy nie pokazuje danych demo.
 * Bez „server-only”: używane także w testach i komponentach serwerowych.
 */
export { trybDemo, type Srodowisko } from "@/lib/portfel/tryb";
