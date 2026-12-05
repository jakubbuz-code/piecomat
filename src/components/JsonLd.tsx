/** Dane strukturalne JSON-LD. Znak „<” jest zamieniany, żeby treść nie zamknęła znacznika. */
export function JsonLd({ dane }: { dane: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(dane).replace(/</g, "\\u003c") }}
    />
  );
}
