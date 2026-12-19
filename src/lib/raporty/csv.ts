/**
 * CSV dla polskiego Excela: separator „;”, BOM UTF-8, CRLF.
 * Komórki zaczynające się od = + - @ (i tabulatora / CR) dostają apostrof, żeby arkusz nie wykonał ich jako formuły.
 */
export function komorka(v: unknown): string {
  if (v == null) return "";
  let s = v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`;
  return /[";\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function doCsv(naglowki: string[], wiersze: unknown[][]): string {
  return "﻿" + [naglowki, ...wiersze].map((w) => w.map(komorka).join(";")).join("\r\n") + "\r\n";
}
