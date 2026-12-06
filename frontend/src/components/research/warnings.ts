/**
 * The backend reports measurement warnings in Russian. Known messages are mapped
 * to i18n keys (with captured numbers) so they are shown in the UI language;
 * unknown messages are shown verbatim.
 */
const PATTERNS: { re: RegExp; key: string; vars?: string[] }[] = [
  { re: /^Мало масштабов/, key: 'research.warn.fewScales' },
  { re: /^R² = ([\d.]+) < 0\.99/, key: 'research.warn.lowR2', vars: ['r2'] },
  { re: /^Маска занимает большую долю/, key: 'research.warn.filled' },
  { re: /^Низкое разрешение/, key: 'research.warn.lowRes' },
  { re: /^Множество определено как/, key: 'research.warn.escapeSet' },
  { re: /^Масштаб близок к пределу точности/, key: 'research.warn.precision' },
  { re: /^Для изображений результат/, key: 'research.warn.image' },
  { re: /^Разрешение ниже (\d+) px/, key: 'research.warn.belowRes', vars: ['px'] },
  { re: /^Изолированные пиксели: ([\d.]+) %/, key: 'research.warn.isolated', vars: ['pct'] },
  { re: /^JPEG — сжатие с потерями/, key: 'research.warn.jpeg' }
];

export function warningKey(msg: string): { key: string; vars: Record<string, string> } | null {
  for (const p of PATTERNS) {
    const m = p.re.exec(msg);
    if (m) {
      const vars: Record<string, string> = {};
      (p.vars || []).forEach((name, i) => {
        vars[name] = m[i + 1];
      });
      return { key: p.key, vars };
    }
  }
  return null;
}

export function translateWarning(msg: string, t: (key: string, vars?: Record<string, string | number>) => string): string {
  const k = warningKey(msg);
  return k ? t(k.key, k.vars) : msg;
}
