/** NIP: 10 cyfr, ostatnia to suma kontrolna (wagi 6,5,7,2,3,4,5,6,7 mod 11). Sprawdzenie w rejestrach robi nadzór ręcznie. */
export const normalizujNip = (nip: string) => nip.replace(/^PL/i, "").replace(/[\s-]/g, "");

export function poprawnyNip(nip: string): boolean {
  const n = normalizujNip(nip);
  if (!/^\d{10}$/.test(n) || /^0+$/.test(n)) return false;
  const wagi = [6, 5, 7, 2, 3, 4, 5, 6, 7];
  const suma = wagi.reduce((s, w, i) => s + w * Number(n[i]), 0) % 11;
  return suma !== 10 && suma === Number(n[9]);
}

export const formatNip = (nip: string) => normalizujNip(nip).replace(/^(\d{3})(\d{3})(\d{2})(\d{2})$/, "$1-$2-$3-$4");
