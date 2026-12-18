import { formatWhatsAppMessage } from "./formatter";
import { parseSheet } from "./parser";
import { buildReportModel } from "./rules";
import { generateSalesReportMessage, SALES_REPORT_MARKER } from "./salesReport";
import type { GenerateResult, ParsedSheetData } from "./types";

function countRecognizedRows(data: ParsedSheetData): number {
  return (
    data.banks.length +
    data.shopSales.length +
    data.teamSales.length +
    data.amante168Sales.length +
    data.separateAccounts.length +
    data.otherCompanyAccounts.length +
    (data.pccCheque !== null ? 1 : 0)
  );
}

/** "bank" is the original bank/cash/shop/team-sales daily report; "sales" is the
 * invoice-based 【銷售數據】 report (nicknamed 小白表). */
export type ReportType = "bank" | "sales";

export function generateWhatsAppMessage(
  raw: string,
  today: Date = new Date(),
  reportType?: ReportType,
): GenerateResult {
  const type = reportType ?? (raw.trim().startsWith(SALES_REPORT_MARKER) ? "sales" : "bank");

  if (type === "sales") {
    return generateSalesReportMessage(raw);
  }

  const parsed = parseSheet(raw);
  if (!parsed.ok) {
    return { ok: false, errorCode: parsed.errorCode };
  }

  const model = buildReportModel(parsed.data, today);
  const message = formatWhatsAppMessage(model);

  return { ok: true, message, rowCount: countRecognizedRows(parsed.data) };
}

export * from "./types";
export { parseSheet } from "./parser";
export { buildReportModel } from "./rules";
export { formatWhatsAppMessage } from "./formatter";
export * from "./salesReport";
