export const colors = {
  Mint: "#9aefbd",
  Lagoon: "#54dce1",
  Sky: "#74b6ff",
  Iris: "#b8a0ff",
  Orchid: "#e995ff",
  Rose: "#ff97b2",
  Peach: "#ffa476",
  Honey: "#ffda78",
};
const rgb = (hex: string) =>
  hex
    .slice(1)
    .match(/../g)!
    .map((x) => parseInt(x, 16));
export function luminance(hex: string) {
  return rgb(hex).reduce((sum, c, i) => {
    const v = c / 255;
    return (
      sum +
      [0.2126, 0.7152, 0.0722][i] *
        (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    );
  }, 0);
}
// Keep the stored hue independent of the tone used on each surface.
export function palette(hex: string, light: boolean) {
  const values = rgb(hex),
    [r, g, b] = values;
  const top = Math.max(...values),
    range = top - Math.min(...values);
  const hue = range
    ? 60 *
      (top === r
        ? (g - b) / range
        : top === g
          ? 2 + (b - r) / range
          : 4 + (r - g) / range)
    : 144;
  const base = luminance(light ? "#dce9e4" : "#394545");
  let tone = light && hex === colors.Mint ? "#09653f" : hex;
  for (let i = 1; i <= 100; i++) {
    const y = luminance(tone);
    if (
      light
        ? (base + 0.05) / (y + 0.05) >= 4.5
        : (y + 0.05) / (base + 0.05) >= 4.5
    )
      break;
    tone =
      "#" +
      values
        .map((v) =>
          Math.round(v + (((light ? 0 : 255) - v) * i) / 100)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("");
  }
  return {
    tone,
    filter:
      "hue-rotate(" +
      Math.round(hue - 144) +
      "deg) saturate(" +
      Math.min(1, range / 64) +
      ")",
  };
}
