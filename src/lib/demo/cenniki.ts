/**
 * Stawki prac (regionalne i instalatorów) są w bazie: tabela StawkaPrac, dane pokazowe z seeda (demo = true).
 * Słownik pozycji: src/lib/cenniki/pozycje.ts.
 */
/** Wartości domyślne kalkulatora – ustawia nadzór techniczny (tu: demo). */
export const domyslneKalkulatora = { rurMb: 20, rurZakres: [10, 40] as [number, number], przebicia: 2, demo: true };
