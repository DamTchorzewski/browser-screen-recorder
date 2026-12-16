const units = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte"] as const;
const byteFormatters = units.map(
  (unit) =>
    new Intl.NumberFormat("en", {
      style: "unit",
      unit,
      unitDisplay: "short",
      maximumFractionDigits: 1,
    }),
);

/** `1536` → `1.5 kB`: decimal units (1 kB = 1000 bytes), as browsers report storage. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "unknown";
  if (bytes < 1000) return `${Math.round(bytes)} B`;
  let value = bytes;
  let index = 0;
  while (value >= 1000 && index < units.length - 1) {
    value /= 1000;
    index += 1;
  }
  return (byteFormatters[index] as Intl.NumberFormat).format(value);
}

/** `83.4` seconds → `1:23.4`; hours appear only when needed (`1:02:03.0`). */
export function formatTimecode(seconds: number, fractionDigits = 1): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const factor = 10 ** fractionDigits;
  const rounded = Math.floor(safe * factor + 1e-6) / factor;
  const h = Math.floor(rounded / 3600);
  const m = Math.floor((rounded % 3600) / 60);
  const s = rounded % 60;
  const sec = s.toFixed(fractionDigits).padStart(fractionDigits > 0 ? 3 + fractionDigits : 2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
