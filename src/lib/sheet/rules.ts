// Name mappings and business rules. Edit the maps/order arrays below to change
// how labels are translated or which order sections appear in — no other module
// needs to change.

import type {
  AmountRow,
  ForeignCurrencyLine,
  ParsedSheetData,
  ReportDate,
  ReportLine,
  ReportModel,
  TeamReportLine,
  TeamRow,
} from "./types";
import { addDays, formatDateHeader, isMonday, normalizeLabel } from "./utils";

export const COMPANY_NAME = "愛德集團";

export const BANK_NAME_MAP: Record<string, string> = {
  "Dah Sing": "大新",
  HSBC: "匯豐",
  Fubon: "富邦",
  CASH: "保險庫 (現金)",
};

/** Separate accounts not held in HKD: printed with their own currency symbol and kept
 * out of the HKD total. */
export const FOREIGN_CURRENCY_ACCOUNT_MAP: Record<string, { label: string; currencySymbol: string }> = {
  "HSBC EUR": { label: "匯豐 (歐元)", currencySymbol: "€" },
};

/** Other-company accounts, always printed under 其他公司戶口 in this order. Matched by
 * label wherever they appear in the sheet (they sit under SEPARATE ACCOUNTS without a heading). */
export const OTHER_COMPANY_ACCOUNT_NAME_MAP: Record<string, string> = {
  "Bank of Communication": "交通",
  "Ant Bank": "螞蟻",
  "Shanghai Commercial Bank": "上海商業",
};

export function isOtherCompanyAccountLabel(label: string): boolean {
  const key = label.trim().toUpperCase();
  return Object.keys(OTHER_COMPANY_ACCOUNT_NAME_MAP).some((k) => k.toUpperCase() === key);
}

export const SHOP_NAME_MAP: Record<string, string> = {
  HQ: "總部",
  PP: "太古廣場",
  EMS: "圓方",
  OC: "海港城",
  K11: "K11M",
  SS: "港島南岸",
  HW: "合和",
  HWH: "合和酒店",
};

export const TEAM_NAME_MAP: Record<string, string> = {
  "HQ TEAM": "總部",
  "OSCAR TEAM": "奧斯卡團隊",
  "VINCENT TEAM": "溫信團隊",
  "JONATHAN TEAM": "港島南岸+合和中心+合和酒店",
};

/** Teams in the AMANTE 168 section, keyed by the part after "168 - ". */
export const AMANTE_168_NAME_MAP: Record<string, string> = {
  Oscar: "奧斯卡團隊",
  Vincent: "溫信團隊",
  Jonathan: "阿莊團隊",
  HQ: "總部團隊",
};

/** Teams whose sales are folded into another team before display (source -> target).
 * Kept so older sheets that still list NIKI TEAM separately roll up correctly. */
export const TEAM_MERGE_MAP: Record<string, string> = {
  "NIKI TEAM": "JONATHAN TEAM",
};

/** Canonical display order for shops/teams. Anything in the data but not listed here
 * is appended at the end, in the order it appeared in the sheet. */
export const SHOP_DISPLAY_ORDER = ["HQ", "PP", "EMS", "OC", "K11", "SS", "HW", "HWH"];
export const TEAM_DISPLAY_ORDER = ["HQ TEAM", "OSCAR TEAM", "VINCENT TEAM", "JONATHAN TEAM"];
export const AMANTE_168_DISPLAY_ORDER = ["Oscar", "Vincent", "Jonathan", "HQ"];

export function mapName(map: Record<string, string>, rawLabel: string): string {
  const trimmed = rawLabel.trim();
  const entry = Object.entries(map).find(([key]) => key.toUpperCase() === trimmed.toUpperCase());
  return entry ? entry[1] : trimmed;
}

export function reorderByCanonical<T extends { label: string }>(items: T[], canonicalOrder: string[]): T[] {
  const byKey = new Map(items.map((item) => [item.label.trim().toUpperCase(), item] as const));
  const used = new Set<string>();
  const ordered: T[] = [];

  for (const key of canonicalOrder) {
    const found = byKey.get(key.toUpperCase());
    if (found) {
      ordered.push(found);
      used.add(key.toUpperCase());
    }
  }
  for (const item of items) {
    const key = item.label.trim().toUpperCase();
    if (!used.has(key)) ordered.push(item);
  }
  return ordered;
}

function sum(items: { amount: number }[]): number {
  return items.reduce((total, item) => total + item.amount, 0);
}

/** Totals are computed from the listed rows rather than read from the sheet's
 * BANK TOTAL / ALL TOTAL cells, so the message always agrees with its own lines. */
function sumOrNull(items: { amount: number }[]): number | null {
  return items.length > 0 ? sum(items) : null;
}

/** Every fixed account in fixed order, with its sheet amount or null (blank for manual
 * entry), followed by any other rows from the OTHER COMPANY ACCOUNTS section in sheet order. */
function buildOtherCompanyAccounts(rows: AmountRow[]): { label: string; amount: number | null }[] {
  const fixed = Object.entries(OTHER_COMPANY_ACCOUNT_NAME_MAP).map(([sheetLabel, label]) => {
    const row = rows.find((r) => r.label.trim().toUpperCase() === sheetLabel.toUpperCase());
    return { label, amount: row ? row.amount : null };
  });
  const extras = rows
    .filter((r) => !isOtherCompanyAccountLabel(r.label))
    .map((r) => ({ label: r.label, amount: r.amount }));
  return [...fixed, ...extras];
}

function toReportDate(date: Date): ReportDate {
  return { month: date.getMonth() + 1, day: date.getDate() };
}

/** Yesterday, unless today is Monday — then last Friday, last Saturday, and yesterday (Sunday). */
function computeCigarSalesDates(today: Date): ReportDate[] {
  const yesterday = addDays(today, -1);
  if (isMonday(today)) {
    return [addDays(today, -3), addDays(today, -2), yesterday].map(toReportDate);
  }
  return [toReportDate(yesterday)];
}

/** Totals aligned with computeCigarSalesDates: [Friday, Saturday, Sunday] on Monday, else [previous day]. */
function computeCigarSalesDayTotals(data: ParsedSheetData, today: Date): (number | null)[] {
  if (isMonday(today)) {
    return [data.fridayTotalSales, data.saturdayTotalSales, data.sundayTotalSales];
  }
  return [data.previousDayTotalSales];
}

/** Folds each TEAM_MERGE_MAP source row into its target row (adding amounts and sheet
 * percentages). If the target is missing, the source row takes its place. */
function mergeTeams(teamSales: TeamRow[]): TeamRow[] {
  const merged: TeamRow[] = [];
  const byKey = new Map<string, TeamRow>();
  for (const team of teamSales) {
    const rawKey = team.label.trim().toUpperCase();
    const target = Object.entries(TEAM_MERGE_MAP).find(([source]) => source.toUpperCase() === rawKey)?.[1];
    const key = (target ?? team.label).trim().toUpperCase();
    const existing = byKey.get(key);
    if (existing) {
      existing.amount += team.amount;
      existing.percent =
        existing.percent !== null && team.percent !== null ? existing.percent + team.percent : null;
    } else {
      const row = { ...team, label: target ?? team.label };
      byKey.set(key, row);
      merged.push(row);
    }
  }
  return merged;
}

function buildTeamReportLines(teamSales: TeamRow[]): TeamReportLine[] {
  const ordered = reorderByCanonical(mergeTeams(teamSales), TEAM_DISPLAY_ORDER);
  const total = sum(ordered);
  return ordered.map((team) => ({
    label: mapName(TEAM_NAME_MAP, team.label),
    amount: team.amount,
    // Prefer the sheet's own percentage column; fall back to computing it from
    // the team totals if that column wasn't pasted in.
    percent: team.percent ?? (total > 0 ? (team.amount / total) * 100 : 0),
  }));
}

function buildReportLines(rows: AmountRow[], map: Record<string, string>): ReportLine[] {
  return rows.map((row) => ({ label: mapName(map, row.label), amount: row.amount }));
}

/** Splits the separate accounts into HKD rows and known foreign-currency rows. */
function splitSeparateAccounts(rows: AmountRow[]): { hkd: AmountRow[]; foreign: ForeignCurrencyLine[] } {
  const hkd: AmountRow[] = [];
  const foreign: ForeignCurrencyLine[] = [];
  for (const row of rows) {
    const account = FOREIGN_CURRENCY_ACCOUNT_MAP[normalizeLabel(row.label)];
    if (account) foreign.push({ ...account, amount: row.amount });
    else hkd.push(row);
  }
  return { hkd, foreign };
}

export function buildReportModel(data: ParsedSheetData, today: Date): ReportModel {
  const banks = buildReportLines(data.banks, BANK_NAME_MAP);
  const { hkd, foreign: foreignCurrencyAccounts } = splitSeparateAccounts(data.separateAccounts);
  const separateAccounts = buildReportLines(hkd, BANK_NAME_MAP);
  const shopSales = buildReportLines(reorderByCanonical(data.shopSales, SHOP_DISPLAY_ORDER), SHOP_NAME_MAP);
  const teamSales = buildTeamReportLines(data.teamSales);
  const amante168Sales = buildReportLines(
    reorderByCanonical(data.amante168Sales, AMANTE_168_DISPLAY_ORDER),
    AMANTE_168_NAME_MAP,
  );

  const cigarSalesTotal = shopSales.length > 0 ? sum(shopSales) : null;
  const monthSalesTotal =
    data.salesTotal ?? (teamSales.length > 0 ? sum(teamSales) : cigarSalesTotal);

  return {
    dateHeader: formatDateHeader(today),
    banks,
    companyCashTotal: sumOrNull(banks),
    separateAccounts,
    separateAccountsTotal: sumOrNull(separateAccounts),
    foreignCurrencyAccounts,
    otherCompanyAccounts: buildOtherCompanyAccounts(data.otherCompanyAccounts),
    pccCheque: data.pccCheque,
    shopSales,
    teamSales,
    amante168Sales,
    amante168SalesTotal: sumOrNull(amante168Sales),
    cigarSalesTotal,
    monthSalesTotal,
    month: today.getMonth() + 1,
    cigarSalesDates: computeCigarSalesDates(today),
    cigarSalesDayTotals: computeCigarSalesDayTotals(data, today),
  };
}
