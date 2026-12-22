import { Product } from '../hooks/use-sales-order-cache';

export interface ParsedWaLine {
  id: string;
  rawLine: string;
  qty: number;
  unitHint: string;
  matchedProduct: Product | null;
  alternatives: Product[];
  unitLevel: 1 | 2 | 3;
  score: number;
  selected: boolean;
}

const UNIT_ALIASES: Record<string, string[]> = {
  dus: ['dus', 'dos', 'karton', 'krt', 'ctn', 'crt', 'box', 'bx'],
  zak: ['zak', 'sak', 'krg', 'karung'],
  pcs: ['pcs', 'pc', 'bh', 'buah', 'biji', 'bj', 'btg', 'batang'],
  kg: ['kg', 'kilo', 'kilogram'],
  bks: ['bks', 'bungkus', 'bgks'],
  bal: ['bal', 'ball'],
  pak: ['pak', 'pack', 'pck'],
  slop: ['slop', 'slp'],
  btl: ['btl', 'botol'],
  klg: ['klg', 'kaleng'],
  lt: ['lt', 'ltr', 'liter'],
  rcg: ['rcg', 'renceng', 'renteng'],
};

const ALL_UNIT_WORDS = new Set(Object.values(UNIT_ALIASES).flat());

const normalizeUnitGroup = (u: string): string | null => {
  const low = u.toLowerCase().trim();
  for (const [group, words] of Object.entries(UNIT_ALIASES)) {
    if (words.includes(low)) return group;
  }
  return null;
};

const tokenize = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

function matchUnitLevel(prod: Product, unitHint: string): 1 | 2 | 3 {
  if (!unitHint) return 1;
  const hintLow = unitHint.toLowerCase().trim();
  const hintGrp = normalizeUnitGroup(hintLow);

  const candidates: { level: 1 | 2 | 3; name: string | null }[] = [
    { level: 1, name: prod.unit1 },
    { level: 2, name: prod.unit2 },
    { level: 3, name: prod.unit3 },
  ];

  for (const c of candidates) {
    if (!c.name) continue;
    const uLow = c.name.toLowerCase().trim();
    if (uLow === hintLow) return c.level;
    const uGrp = normalizeUnitGroup(uLow);
    if (hintGrp && uGrp && hintGrp === uGrp) return c.level;
  }
  return 1;
}

function extractQtyAndQuery(rawLine: string): {
  qty: number;
  unitHint: string;
  queryText: string;
} {
  // Strip leading bullets/numbering like "1.", "1)", "-", "*", "•"
  let line = rawLine.trim().replace(/^(\d+[.)]\s*|[-*•]+\s*)/, '').trim();

  let qty = 1;
  let unitHint = '';

  // Pattern A: trailing qty + optional unit, e.g. "Minyak Bimoli 3 dus" or "Minyak x3" or "Minyak = 3 dus"
  const trailingMatch = line.match(
    /(?:^|\s)(?:x\s*|×\s*|@|=\s*)?(\d+(?:[.,]\d+)?)\s*([a-zA-Z]{1,10})?\s*$/,
  );

  // Pattern B: leading qty + optional unit, e.g. "3 dus Minyak Bimoli" or "3x Minyak"
  const leadingMatch = line.match(
    /^(\d+(?:[.,]\d+)?)\s*(?:x\s*|×\s*)?([a-zA-Z]{1,10})?\s+(.+)$/,
  );

  if (trailingMatch && trailingMatch[1]) {
    const unitCandidate = (trailingMatch[2] || '').toLowerCase();
    // Avoid mistaking product size like "2L" or "500ml" or "250gr" for order qty unless it's a known order unit
    const isSizeOnly =
      unitCandidate !== '' &&
      !ALL_UNIT_WORDS.has(unitCandidate) &&
      ['ml', 'l', 'gr', 'g', 'gram', 'mg', 'cm', 'mm'].includes(unitCandidate);

    if (!isSizeOnly) {
      const parsed = parseFloat(trailingMatch[1].replace(',', '.'));
      if (Number.isFinite(parsed) && parsed > 0) {
        qty = parsed;
        if (unitCandidate && ALL_UNIT_WORDS.has(unitCandidate)) {
          unitHint = unitCandidate;
          line = line.slice(0, trailingMatch.index).trim();
        } else if (!unitCandidate) {
          line = line.slice(0, trailingMatch.index).trim();
        }
      }
    }
  } else if (leadingMatch && leadingMatch[1]) {
    const parsed = parseFloat(leadingMatch[1].replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 0) {
      qty = parsed;
      const unitCandidate = (leadingMatch[2] || '').toLowerCase();
      if (unitCandidate && ALL_UNIT_WORDS.has(unitCandidate)) {
        unitHint = unitCandidate;
        line = leadingMatch[3].trim();
      } else {
        line = (leadingMatch[2] ? `${leadingMatch[2]} ` : '') + leadingMatch[3].trim();
      }
    }
  }

  return { qty, unitHint, queryText: line.trim() };
}

export function parseWaOrderText(
  rawText: string,
  products: Product[],
): ParsedWaLine[] {
  if (!rawText.trim()) return [];

  // Split by newlines; also split comma-separated items if each part looks like it has a number
  const rawLines = rawText
    .split(/\r?\n/)
    .flatMap(l => {
      const parts = l.split(',');
      if (
        parts.length > 1 &&
        parts.every(p => p.trim().length > 2 && /\d/.test(p))
      ) {
        return parts;
      }
      return [l];
    })
    .map(l => l.trim())
    .filter(l => l.length >= 2);

  // Pre-tokenize product names once
  const indexed = products.map(p => ({
    prod: p,
    nameLow: p.name.toLowerCase(),
    pkeyLow: p.pkey.toLowerCase(),
    tokens: tokenize(p.name),
  }));

  return rawLines.map((rawLine, idx) => {
    const { qty, unitHint, queryText } = extractQtyAndQuery(rawLine);
    const qTokens = tokenize(queryText);
    const qLow = queryText.toLowerCase();

    if (qTokens.length === 0) {
      return {
        id: `wa-${idx}-${Date.now()}`,
        rawLine,
        qty,
        unitHint,
        matchedProduct: null,
        alternatives: [],
        unitLevel: 1,
        score: 0,
        selected: false,
      };
    }

    const scored: { prod: Product; score: number }[] = [];

    for (const item of indexed) {
      if (item.pkeyLow === qLow) {
        scored.push({ prod: item.prod, score: 100 });
        continue;
      }

      let matchedTokens = 0;
      let partialScore = 0;
      for (const qt of qTokens) {
        if (item.tokens.includes(qt)) {
          matchedTokens += 1;
          partialScore += 1;
        } else if (item.tokens.some(pt => pt.startsWith(qt) || qt.startsWith(pt))) {
          matchedTokens += 0.7;
          partialScore += 0.7;
        }
      }

      if (partialScore === 0) continue;

      let score = (matchedTokens / qTokens.length) * 70;
      // Bonus for covering product tokens (prevents overly broad match)
      score += (matchedTokens / Math.max(1, item.tokens.length)) * 20;
      // Bonus for exact phrase inclusion
      if (item.nameLow.includes(qLow)) score += 15;

      if (score >= 25) {
        scored.push({ prod: item.prod, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const best = scored[0]?.prod ?? null;
    const bestScore = scored[0]?.score ?? 0;
    const alternatives = scored.slice(0, 4).map(s => s.prod);

    return {
      id: `wa-${idx}-${Date.now()}`,
      rawLine,
      qty,
      unitHint,
      matchedProduct: best,
      alternatives,
      unitLevel: best ? matchUnitLevel(best, unitHint) : 1,
      score: bestScore,
      selected: best !== null,
    };
  });
}
