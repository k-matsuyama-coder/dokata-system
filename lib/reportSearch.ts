export type ReportSearchFilters = { keyword: string; from: string; to: string };
export const EMPTY_REPORT_SEARCH: ReportSearchFilters = { keyword: "", from: "", to: "" };

function normalize(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase("ja-JP").replace(/\s+/g, " ").trim();
}

export function matchesReportSearch(report: Record<string, unknown>, filters: ReportSearchFilters): boolean {
  const date = typeof report.report_date === "string" ? report.report_date : "";
  if (filters.from && (!date || date < filters.from)) return false;
  if (filters.to && (!date || date > filters.to)) return false;
  const tokens = normalize(filters.keyword).split(" ").filter(Boolean);
  if (!tokens.length) return true;
  const keys = ["site_name", "contractor_name", "worker_name", "work_description", "members", "driver_name", "operator_name", "heavy_equipment", "note"];
  const memberNames = Array.isArray(report.member_details)
    ? report.member_details.flatMap(entry => entry && typeof entry === "object" && typeof entry.name === "string" ? [entry.name] : [])
    : [];
  const haystack = normalize([...keys.map(key => typeof report[key] === "string" ? report[key] : ""), ...memberNames].join(" "));
  return tokens.every(token => haystack.includes(token));
}

export function hasReportSearch(filters: ReportSearchFilters): boolean {
  return Boolean(filters.keyword.trim() || filters.from || filters.to);
}
