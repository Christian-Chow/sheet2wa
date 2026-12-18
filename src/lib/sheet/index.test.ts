import { describe, expect, it } from "vitest";
import { generateWhatsAppMessage } from "./index";

const EXAMPLE_INPUT = [
  "AMANTE BANK\t",
  "Dah Sing\t28,969.00",
  "HSBC\t1,376,304.36",
  "CASH \t90,738.40",
  "BANK TOTAL\t1,496,011.76",
  "PCC Cheque\t1,392,681.39",
  "\t",
  "SEPARATE ACCOUNTS\t",
  "Fubon\t2,000,000.00",
  "\t",
  "OTHER COMPANY ACCOUNTS\t",
  "Bank of Communication\t2,996.69",
  "Ant Bank\t615.30",
  "Shanghai Commercial Bank\t5,000.00",
  "\t",
  "SHOP SALES\t",
  "HQ\t109,440.00",
  "PP\t302,674.00",
  "EMS\t508,489.00",
  "OC\t536,063.00",
  "K11\t598,733.00",
  "SS\t180,091.00",
  "HW\t133,603.00",
  "HWH\t45,467.00",
  "\t",
  "HQ TEAM\t109,440.00",
  "OSCAR TEAM\t811,163.00",
  "VINCENT TEAM\t1,134,796.00",
  "JONATHAN TEAM\t359,161.00",
  "\t",
  "\t",
  "Friday Total Sales\t",
  "Saturday Total Sales\t",
  "Sunday Total Sales\t",
  "Previous Day Total Sales\t242,570.00",
  "\t",
  "SALES TOTAL\t2,414,560.00",
].join("\n");

// 2026-08-06 is a Thursday, so cigar sales fall back to a single "yesterday" line.
const THURSDAY = new Date(2026, 7, 6);

const ACCOUNTS_SECTION = [
  "2026.08.06",
  "*愛德集團*",
  "1) 大新 : $28,969",
  "2) 匯豐 : $1,376,304.36",
  "3) 保險庫 (現金) : $90,738.4",
  "*總港幣屬公司共 : $1,496,011.76*",
  "[太平洋雪茄尚未扣帳支票總共 : $1,392,681.39]",
  "________",
  "分隔戶口",
  "4) 富邦 : $2,000,000",
  "*總港幣屬分隔戶口共 : $2,000,000*",
  "________",
  "其他公司戶口",
  "5) 交通 : $2,996.69",
  "6) 螞蟻 : $615.3",
  "7) 上海商業 : $5,000",
].join("\n");

const EXPECTED_MESSAGE = [
  ACCOUNTS_SECTION,
  "________",
  [
    "*雪茄銷售業績*",
    "8月份",
    "總部 : $109,440",
    "太古廣場 : $302,674",
    "圓方 : $508,489",
    "海港城 : $536,063",
    "K11M : $598,733",
    "港島南岸 : $180,091",
    "合和 : $133,603",
    "合和酒店 : $45,467",
  ].join("\n"),
  "",
  [
    "總部 : $109,440 (4.53%)",
    "奧斯卡團隊 : $811,163 (33.59%)",
    "溫信團隊 : $1,134,796 (46.99%)",
    "港島南岸+合和中心+合和酒店 : $359,161 (14.87%)",
  ].join("\n"),
  "",
  "[8月5號雪茄總業績 : $242,570]\n*8月份所有銷售總數 : $2,414,560*",
].join("\n");

describe("generateWhatsAppMessage", () => {
  it("produces the exact WhatsApp message for the documented example input", () => {
    const result = generateWhatsAppMessage(EXAMPLE_INPUT, THURSDAY);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.message).toBe(EXPECTED_MESSAGE);
    expect(result.rowCount).toBe(3 + 1 + 1 + 3 + 8 + 4); // banks (incl. cash) + PCC cheque + separate + other company + shop + team
  });

  it("changes the date header, month/day labels, and grand total when a different date is passed in", () => {
    // 2026-03-21 is a Saturday, so yesterday is 2026-03-20.
    const result = generateWhatsAppMessage(EXAMPLE_INPUT, new Date(2026, 2, 21));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.message).toContain("2026.03.21\n*愛德集團*");
    expect(result.message).toContain("*雪茄銷售業績*\n3月份\n");
    expect(result.message).toContain("[3月20號雪茄總業績 : $242,570]");
  });

  it("lists last Friday, last Saturday, and yesterday's cigar sales when today is Monday", () => {
    // 2026-08-10 is a Monday.
    const result = generateWhatsAppMessage(EXAMPLE_INPUT, new Date(2026, 7, 10));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.message).toContain(
      "[8月7號雪茄總業績 : ]\n[8月8號雪茄總業績 : ]\n[8月9號雪茄總業績 : ]\n*8月份所有銷售總數 : $2,414,560*",
    );
  });

  it("leaves an other-company account or the PCC cheque blank when the sheet has no value for it", () => {
    const input = EXAMPLE_INPUT.replace("PCC Cheque\t1,392,681.39", "PCC Cheque\t").replace("Ant Bank\t615.30", "Ant Bank\t");
    const result = generateWhatsAppMessage(input, THURSDAY);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.message).toContain("[太平洋雪茄尚未扣帳支票總共 : ]");
    expect(result.message).toContain("其他公司戶口\n5) 交通 : $2,996.69\n6) 螞蟻 : \n7) 上海商業 : $5,000");
  });

  it("still picks out the known other-company accounts when the OTHER COMPANY ACCOUNTS heading is missing", () => {
    const input = EXAMPLE_INPUT.replace("OTHER COMPANY ACCOUNTS\t\n", "");
    const result = generateWhatsAppMessage(input, THURSDAY);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.message).toContain("分隔戶口\n4) 富邦 : $2,000,000\n*總港幣屬分隔戶口共 : $2,000,000*");
    expect(result.message).toContain("其他公司戶口\n5) 交通 : $2,996.69\n6) 螞蟻 : $615.3\n7) 上海商業 : $5,000");
  });

  it("appends unknown rows under OTHER COMPANY ACCOUNTS after the fixed accounts", () => {
    const input = EXAMPLE_INPUT.replace(
      "Shanghai Commercial Bank\t5,000.00",
      "Shanghai Commercial Bank\t5,000.00\nNew Bank\t100.00",
    );
    const result = generateWhatsAppMessage(input, THURSDAY);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.message).toContain("7) 上海商業 : $5,000\n8) New Bank : $100\n________");
    expect(result.message).toContain("*總港幣屬分隔戶口共 : $2,000,000*");
  });

  it("numbers separate and other accounts straight after the banks when a section is missing", () => {
    const input = ["AMANTE BANK", "Dah Sing\t30,059.00", "CASH\t4,073.00", "BANK TOTAL\t34,132.00"].join("\n");
    const result = generateWhatsAppMessage(input, THURSDAY);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.message).toBe(
      [
        "2026.08.06",
        "*愛德集團*",
        "1) 大新 : $30,059",
        "2) 保險庫 (現金) : $4,073",
        "*總港幣屬公司共 : $34,132*",
        "[太平洋雪茄尚未扣帳支票總共 : ]",
        "________",
        "其他公司戶口",
        "3) 交通 : ",
        "4) 螞蟻 : ",
        "5) 上海商業 : ",
      ].join("\n"),
    );
  });

  it("omits the accounts sections entirely when there are no bank or separate-account rows", () => {
    const input = ["SHOP SALES", "HQ\t100"].join("\n");
    const result = generateWhatsAppMessage(input, THURSDAY);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.message.startsWith("2026.08.06\n*愛德集團*\n________\n*雪茄銷售業績*\n8月份\n")).toBe(true);
    expect(result.message).not.toContain("交通");
  });

  it("returns a validation error for empty input", () => {
    const result = generateWhatsAppMessage("");
    expect(result).toEqual({ ok: false, errorCode: "EMPTY_INPUT" });
  });

  it("returns a validation error when no known section is found", () => {
    const result = generateWhatsAppMessage("hello\tworld\nfoo\tbar");
    expect(result).toEqual({ ok: false, errorCode: "NO_RECOGNIZABLE_DATA" });
  });
});

describe("sheet with HSBC EUR and AMANTE 168 rows", () => {
  const INPUT = `AMANTE BANK\t\t\t
Dah Sing\t28,969.00\t\t
HSBC\t2,111,031.04\t\t
CASH \t169,252.30\t\t
BANK TOTAL\t2,309,252.34\t\t
PCC Cheque\t1,525,514.70\t\t
\t\t\t
SEPARATE ACCOUNTS\t\t\t
Fubon\t14,960.34\t\t
HSBC EUR\t9,973.00\t\t
OTHER COMPANY ACCOUNTS\t\t\t
Bank of Communication\t2,996.69\t\t
Ant Bank\t615.30\t\t
Shanghai Commercial Bank\t5,000.00\t\t
\t\t\t
SHOP SALES\t\t\t
HQ\t161,013.00\t\t
PP\t675,749.00\t\t
EMS\t1,618,964.00\t\t
OC\t1,198,250.00\t\t
K11\t1,593,651.00\t\t
SS\t324,778.00\t\t
HW\t298,200.00\t\t
HWH\t109,554.00\t\t
168 - Oscar\t45,120.00\t\t
168 - Vincent\t0.00\t\t
168 - Jonathan\t60,076.00\t\t
168 - HQ\t101,020.00\t\t
\t\t\t
\t\t%\t
HQ TEAM\t161,013.00\t2.69245%\t
OSCAR TEAM\t2,294,713.00\t38.37211%\t
VINCENT TEAM\t2,791,901.00\t46.68607%\t
JONATHAN TEAM\t732,532.00\t12.24937%\t
\t\t\t
Friday Total Sales\t\t\t
Saturday Total Sales\t\t\t
Sunday Total Sales\t\t\t
Previous Day Total Sales\t580,582.00\t\t
\t\t\t
SALES TOTAL\t5,980,159.00\t\t`;

  it("produces the exact message, keeping EUR out of the HKD total and 168 out of shop sales", () => {
    const result = generateWhatsAppMessage(INPUT, new Date(2026, 11, 18));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.message).toBe(`2026.12.18
*愛德集團*
1) 大新 : $28,969
2) 匯豐 : $2,111,031.04
3) 保險庫 (現金) : $169,252.3
*總港幣屬公司共 : $2,309,252.34*
[太平洋雪茄尚未扣帳支票總共 : $1,525,514.7]
________
分隔戶口
4) 富邦 : $14,960.34
*總港幣屬分隔戶口共 : $14,960.34*
5) 匯豐 (歐元) : €9,973
________
其他公司戶口
6) 交通 : $2,996.69
7) 螞蟻 : $615.3
8) 上海商業 : $5,000
________
*雪茄銷售業績*
12月份
總部 : $161,013
太古廣場 : $675,749
圓方 : $1,618,964
海港城 : $1,198,250
K11M : $1,593,651
港島南岸 : $324,778
合和 : $298,200
合和酒店 : $109,554

總部 : $161,013 (2.69%)
奧斯卡團隊 : $2,294,713 (38.37%)
溫信團隊 : $2,791,901 (46.68%)
港島南岸+合和中心+合和酒店 : $732,532 (12.24%)

[12月17號雪茄總業績 : $580,582]
*12月份所有銷售總數 : $5,980,159*
________
*AMANTE 168 銷售業績*
奧斯卡團隊 : $45,120
溫信團隊 : $0
阿莊團隊 : $60,076
總部團隊 : $101,020

[12月17號168總業績 : ]
*12月份168_銷售總數 : $206,216*`);
  });
});
