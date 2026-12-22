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

const SHORTHAND_MAP: Record<string, string[]> = {
  p: ['putih'],
  pt: ['putih'],
  pth: ['putih'],
  c: ['coklat'],
  ckt: ['coklat'],
  cklt: ['coklat'],
  cokelat: ['coklat'],
  scht: ['sachet'],
  sct: ['sachet'],
  sch: ['sachet'],
  strw: ['strawberry'],
  strow: ['strawberry'],
  stroberi: ['strawberry'],
  bluebeei: ['blueberry'],
  blueberi: ['blueberry'],
  bluberi: ['blueberry'],
  blubery: ['blueberry'],
  rumbuter: ['butter'],
  rombuter: ['butter'],
  roombutter: ['butter'],
  rumbutter: ['butter'],
  mayones: ['mayonaise'],
  mayonais: ['mayonaise'],
  mayo: ['mayonaise'],
  primaboga: ['prima', 'boga'],
  kiloan: ['kg'],
  kln: ['kg'],
};

const VARIANT_TOKENS = new Set([
  'putih',
  'coklat',
  'strawberry',
  'blueberry',
  'keju',
  'kacang',
  'nanas',
  'pandan',
  'vanila',
  'vanilla',
  'original',
  'merah',
  'kuning',
  'hijau',
  'cream',
  'moca',
  'mocca',
]);

const normalizeUnitGroup = (u: string): string | null => {
  const low = u.toLowerCase().trim();
  for (const [group, words] of Object.entries(UNIT_ALIASES)) {
    if (words.includes(low)) return group;
  }
  return null;
};

const collapseRepeats = (s: string): string => s.replace(/(.)\1{2,}/g, '$1');

const tokenize = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(collapseRepeats);

const expandTokens = (tokens: string[]): string[] => {
  const out: string[] = [];
  for (const t of tokens) {
    if (SHORTHAND_MAP[t]) {
      out.push(...SHORTHAND_MAP[t]);
    } else {
      out.push(t);
    }
  }
  return out;
};

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] =
        a[i - 1] === b[j - 1]
          ? prev
          : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[n];
}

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
  let line = rawLine.trim().replace(/^(\d+[.)]\s*|[-*•]+\s*)/, '').trim();

  let qty = 1;
  let unitHint = '';

  const trailingMatch = line.match(
    /(?:^|\s)(?:x\s*|×\s*|@|=\s*)?(\d+(?:[.,]\d+)?)\s*([a-zA-Z]{1,10})?\s*$/,
  );

  const leadingMatch = line.match(
    /^(\d+(?:[.,]\d+)?)\s*(?:x\s*|×\s*)?([a-zA-Z]{1,10})?\s+(.+)$/,
  );

  if (trailingMatch && trailingMatch[1]) {
    const unitCandidate = (trailingMatch[2] || '').toLowerCase();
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

  const rawLines = rawText
    .split(/\r?\n/)
    .flatMap(l => {
      const parts = l
        .split(',')
        .map(p => p.trim())
        .filter(p => p.length > 0);
      if (
        parts.length > 1 &&
        parts.filter(p => /\d/.test(p)).length >= Math.ceil(parts.length * 0.6)
      ) {
        return parts;
      }
      return [l.trim()];
    })
    .filter(l => l.length >= 2);

  const indexed = products.map(p => {
    const tokens = expandTokens(tokenize(p.name));
    return {
      prod: p,
      nameLow: p.name.toLowerCase(),
      joinedName: tokens.join(''),
      pkeyLow: p.pkey.toLowerCase(),
      tokens,
    };
  });

  let lastBaseTokens: string[] = [];

  return rawLines.map((rawLine, idx) => {
    const { qty, unitHint, queryText } = extractQtyAndQuery(rawLine);
    let qTokens = expandTokens(tokenize(queryText));

    if (
      qTokens.length > 0 &&
      qTokens.length <= 2 &&
      VARIANT_TOKENS.has(qTokens[0]) &&
      lastBaseTokens.length > 0
    ) {
      qTokens = [...lastBaseTokens, ...qTokens];
    } else if (qTokens.length > 0) {
      const base = qTokens.filter(t => !VARIANT_TOKENS.has(t));
      if (base.length > 0) {
        lastBaseTokens = base;
      }
    }

    const qLow = qTokens.join(' ');
    const joinedQuery = qTokens.join('');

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
      let brandBonus = 0;
      for (const qt of qTokens) {
        if (item.tokens.includes(qt)) {
          matchedTokens += 1;
          if (qt.length >= 4 && !VARIANT_TOKENS.has(qt)) brandBonus += 15;
        } else if (
          qt.length >= 3 &&
          item.tokens.some(pt => pt.startsWith(qt) || qt.startsWith(pt))
        ) {
          matchedTokens += 0.75;
          if (qt.length >= 4 && !VARIANT_TOKENS.has(qt)) brandBonus += 10;
        } else if (
          qt.length >= 5 &&
          item.tokens.some(pt => pt.length >= 5 && levenshtein(qt, pt) <= 2)
        ) {
          matchedTokens += 0.7;
          brandBonus += 10;
        } else if (qt.length >= 5 && item.joinedName.includes(qt)) {
          matchedTokens += 0.85;
          brandBonus += 15;
        }
      }

      if (matchedTokens === 0) continue;

      let score = (matchedTokens / qTokens.length) * 70 + brandBonus;
      score += (matchedTokens / Math.max(1, item.tokens.length)) * 20;
      if (item.nameLow.includes(qLow)) score += 15;
      if (joinedQuery.length >= 5 && item.joinedName.includes(joinedQuery)) {
        score += 22;
      }

      if (score >= 35) {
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
