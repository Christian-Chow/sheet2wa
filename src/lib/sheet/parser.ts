// Parses pasted Google Sheets content into structured data, detecting sections by
// their labels (not fixed row numbers) so it keeps working if rows are inserted,
// reordered, or a section is missing entirely.

import { isOtherCompanyAccountLabel } from "./rules";
import { normalizeLabel, parseNumber, splitRow } from "./utils";
import type { AmountRow, ParsedSheetData, ParseResult } from "./types";

type Section = "NONE" | "BANK" | "SEPARATE_ACCOUNTS" | "OTHER_COMPANY_ACCOUNTS" | "SHOP_SALES" | "TEAM_SALES";

/** Team rows (e.g. "OSCAR TEAM") are recognized by label rather than a required heading,
 * since real sheets don't always include an explicit "TEAM SALES" section row. */
function looksLikeTeamLabel(label: string): boolean {
  return /\bTEAM$/i.test(label.trim());
}

/** AMANTE 168 rows (e.g. "168 - Oscar") sit under SHOP SALES but are reported separately. */
const AMANTE_168_LABEL = /^168\s*-\s*(.+)$/;

export function parseSheet(raw: string): ParseResult {
  const lines = raw
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map(splitRow)
    .filter((cells) => cells.some((cell) => cell.trim() !== ""));

  if (lines.length === 0) {
    return { ok: false, errorCode: "EMPTY_INPUT" };
  }

  const data: ParsedSheetData = {
    banks: [],
    bankTotal: null,
    separateAccounts: [],
    otherCompanyAccounts: [],
    pccCheque: null,
    allTotal: null,
    shopSales: [],
    teamSales: [],
    amante168Sales: [],
    salesTotal: null,
    fridayTotalSales: null,
    saturdayTotalSales: null,
    sundayTotalSales: null,
    previousDayTotalSales: null,
  };

  let section: Section = "NONE";

  for (const cells of lines) {
    const label = (cells[0] ?? "").trim();
    const key = normalizeLabel(label);
    if (!key) continue;

    if (key === "BANK" || key === "AMANTE BANK") {
      section = "BANK";
      continue;
    }
    if (key === "BANK TOTAL") {
      data.bankTotal = parseNumber(cells[1]);
      section = "NONE";
      continue;
    }
    if (key === "PCC CHEQUE") {
      data.pccCheque = parseNumber(cells[1]);
      continue;
    }
    if (key === "SEPARATE ACCOUNTS") {
      section = "SEPARATE_ACCOUNTS";
      continue;
    }
    if (key === "OTHER COMPANY ACCOUNTS") {
      section = "OTHER_COMPANY_ACCOUNTS";
      continue;
    }
    if (key === "ALL TOTAL") {
      data.allTotal = parseNumber(cells[1]);
      section = "NONE";
      continue;
    }
    if (key === "SHOP SALES") {
      section = "SHOP_SALES";
      continue;
    }
    if (key === "TEAM SALES") {
      section = "TEAM_SALES";
      continue;
    }
    if (key === "SALES TOTAL") {
      data.salesTotal = parseNumber(cells[1]);
      section = "NONE";
      continue;
    }
    if (key === "FRIDAY TOTAL SALES") {
      data.fridayTotalSales = parseNumber(cells[1]);
      continue;
    }
    if (key === "SATURDAY TOTAL SALES") {
      data.saturdayTotalSales = parseNumber(cells[1]);
      continue;
    }
    if (key === "SUNDAY TOTAL SALES") {
      data.sundayTotalSales = parseNumber(cells[1]);
      continue;
    }
    if (key === "PREVIOUS DAY TOTAL SALES") {
      data.previousDayTotalSales = parseNumber(cells[1]);
      continue;
    }

    if (looksLikeTeamLabel(label)) {
      const amount = parseNumber(cells[1]);
      if (amount === null) continue;
      data.teamSales.push({ label, amount, percent: parseNumber(cells[2]) });
      continue;
    }

    const amount = parseNumber(cells[1]);
    if (amount === null) continue;
    const row: AmountRow = { label, amount };

    const amante168Match = label.match(AMANTE_168_LABEL);
    if (amante168Match) {
      data.amante168Sales.push({ label: amante168Match[1], amount });
      continue;
    }

    // Fallback for sheets without the OTHER COMPANY ACCOUNTS heading, where these
    // rows sit under SEPARATE ACCOUNTS: pick the known ones out by label.
    if (section === "OTHER_COMPANY_ACCOUNTS" || isOtherCompanyAccountLabel(label)) {
      data.otherCompanyAccounts.push(row);
      continue;
    }

    switch (section) {
      case "BANK":
        data.banks.push(row);
        break;
      case "SEPARATE_ACCOUNTS":
        data.separateAccounts.push(row);
        break;
      case "SHOP_SALES":
        data.shopSales.push(row);
        break;
      case "TEAM_SALES":
        data.teamSales.push({ label, amount, percent: parseNumber(cells[2]) });
        break;
      case "NONE":
        break;
    }
  }

  if (
    data.banks.length === 0 &&
    data.shopSales.length === 0 &&
    data.teamSales.length === 0 &&
    data.amante168Sales.length === 0
  ) {
    return { ok: false, errorCode: "NO_RECOGNIZABLE_DATA" };
  }

  return { ok: true, data };
}
