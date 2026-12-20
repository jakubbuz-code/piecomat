import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { marka } from "@/config/marka";

/** Rozmiar obrazka podglądu (Open Graph) – zalecany przez Facebooka i WhatsAppa. */
export const rozmiarOg = { width: 1200, height: 630 };
export const typOg = "image/png";

export interface DaneObrazkaOg {
  /** Mały napis nad tytułem, np. „Poradnik” albo nazwa kategorii. */
  nadtytul?: string;
  tytul: string;
  /** Krótkie pigułki z parametrami, np. „Moc: 8 kW”. */
  cechy?: string[];
  /** Model albo dane pokazowe – wyraźna etykieta „demo”. */
  demo?: boolean;
  /** Dolny napis; domyślnie hasło marki. */
  stopka?: string;
}

/** Czcionki i logo czytane z dysku (assets/fonts, public/logo) – bez pobierania z sieci w trakcie renderu. */
async function zasoby() {
  const fonty = path.join(process.cwd(), "assets", "fonts");
  const [reg, bold, logo] = await Promise.all([
    readFile(path.join(fonty, "DejaVuSans.ttf")),
    readFile(path.join(fonty, "DejaVuSans-Bold.ttf")),
    readFile(path.join(process.cwd(), "public", "logo", "logo-ciemne.png")),
  ]);
  return { reg, bold, logo: `data:image/png;base64,${logo.toString("base64")}` };
}

/** Skraca zbyt długi tytuł, żeby zmieścił się w trzech wierszach. */
export function skrocTytul(t: string, max = 90): string {
  const czysty = t.replace(/\s+/g, " ").trim();
  return czysty.length <= max ? czysty : `${czysty.slice(0, max - 1).trimEnd()}…`;
}

export async function obrazekOg(d: DaneObrazkaOg): Promise<ImageResponse> {
  const { reg, bold, logo } = await zasoby();
  const k = marka.kolory;
  const tytul = skrocTytul(d.tytul);
  const rozmiarTytulu = tytul.length > 60 ? 54 : tytul.length > 35 ? 64 : 76;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: k.granatNocy, color: k.cieplaBiel, fontFamily: "DejaVu Sans", position: "relative" }}>
        <div style={{ position: "absolute", right: -230, top: -260, width: 560, height: 560, borderRadius: 560, background: k.plomien, opacity: 0.16, display: "flex" }} />
        <div style={{ position: "absolute", left: 0, bottom: 0, width: "100%", height: 14, background: k.plomien, display: "flex" }} />
        <div style={{ display: "flex", flexDirection: "column", padding: "56px 72px 48px", height: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
            <img src={logo} width={248} height={72} />
            {d.demo && (
              <div style={{ display: "flex", padding: "8px 22px", borderRadius: 999, border: `3px solid ${k.plomien}`, color: k.plomien, fontSize: 30, fontWeight: 700, letterSpacing: 2 }}>DEMO</div>
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
            {d.nadtytul && <div style={{ display: "flex", fontSize: 30, color: k.plomien, fontWeight: 700, marginBottom: 18 }}>{skrocTytul(d.nadtytul, 50)}</div>}
            <div style={{ display: "flex", fontSize: rozmiarTytulu, fontWeight: 700, lineHeight: 1.12, maxWidth: 1050 }}>{tytul}</div>
            {d.cechy && d.cechy.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 16, marginTop: 34 }}>
                {d.cechy.slice(0, 4).map((c) => (
                  <div key={c} style={{ display: "flex", padding: "10px 22px", borderRadius: 14, background: "rgba(246,244,239,0.1)", fontSize: 28 }}>{c}</div>
                ))}
              </div>
            )}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: "rgba(246,244,239,0.75)" }}>
            <div style={{ display: "flex" }}>{d.stopka ?? marka.haslo}</div>
            <div style={{ display: "flex", fontWeight: 700, color: k.cieplaBiel }}>{marka.domena}</div>
          </div>
        </div>
      </div>
    ),
    {
      ...rozmiarOg,
      fonts: [
        { name: "DejaVu Sans", data: reg, weight: 400, style: "normal" },
        { name: "DejaVu Sans", data: bold, weight: 700, style: "normal" },
      ],
    },
  );
}
