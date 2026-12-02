// Conservative screening for the local fixture adapter. The live API owns publication.
export function screenedText(value, privateName = "") {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || /[@<>]|https?:|www\.|(?:\d[\s().+-]*){6,}/iu.test(text)) return null;
  if (privateName && text.toLowerCase().includes(privateName.toLowerCase())) return null;
  return text;
}
