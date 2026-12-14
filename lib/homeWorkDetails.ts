import { supabase } from "@/lib/supabase";
import { fetchAllRows } from "@/lib/fetchAllRows";

export type HomeDetailKind = "work" | "overtime" | "driver" | "operator";
export type HomeReport = { id: string; report_date: string; site_name: string | null; shift_type: string | null };
export type HomeMember = { report_id: string; overtime: number | null; is_driver: boolean | null };
export type HomeOperatorReport = HomeReport & { operator_name: string | null; heavy_equipment: string | null };
export type HomeDetailRow = { key: string; date: string; shift: "day" | "night"; sites: string[]; value: number; equipment?: string | null };
export type HomeWorkDetails = {
  employeeName: string;
  from: string;
  through: string;
  rows: Record<HomeDetailKind, HomeDetailRow[]>;
  totals: { dayCount: number; nightCount: number; dayOvertime: number; nightOvertime: number; driverCount: number; operatorCount: number };
};

export async function fetchHomeOperatorReports(organizationId: string, yearMonth: string, signal: AbortSignal, throughDate: string): Promise<HomeOperatorReport[]> {
  const [year, month] = yearMonth.split("-").map(Number);
  const nextMonth = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  const { data, error } = await fetchAllRows((from, to) => supabase
    .from("daily_reports")
    .select("id, report_date, site_name, shift_type, operator_name, heavy_equipment")
    .eq("organization_id", organizationId)
    .eq("is_checked", true)
    .gte("report_date", `${yearMonth}-01`)
    .lt("report_date", nextMonth)
    .lte("report_date", throughDate)
    .not("operator_name", "is", null)
    .abortSignal(signal)
    .order("id", { ascending: true })
    .range(from, to));
  if (error) throw error;
  return (data ?? []) as HomeOperatorReport[];
}

export function buildHomeWorkDetails(members: HomeMember[], reports: HomeReport[], operators: HomeOperatorReport[], employeeName: string, through: string): HomeWorkDetails {
  const from = through.slice(0, 7) + "-01";
  const inPeriod = (date: string) => date >= from && date <= through;
  const reportMap = new Map(reports.filter(report => inPeriod(report.report_date)).map(report => [report.id, report]));
  const work = new Map<string, HomeDetailRow>();
  const overtime = new Map<string, HomeDetailRow>();
  const driver = new Map<string, HomeDetailRow>();
  const operator = new Map<string, HomeDetailRow>();
  const baseRow = (report: HomeReport): HomeDetailRow => ({ key: report.id, date: report.report_date, shift: report.shift_type === "night" ? "night" : "day", sites: [report.site_name?.trim() || "現場名未登録"], value: 1 });
  for (const member of members) {
    const report = reportMap.get(member.report_id);
    if (!report) continue;
    const row = baseRow(report);
    const workKey = `${row.date}_${row.shift}`;
    const day = work.get(workKey) ?? { ...row, key: workKey, sites: [] };
    if (!day.sites.includes(row.sites[0])) day.sites.push(row.sites[0]);
    work.set(workKey, day);
    const overtimeRow = overtime.get(report.id) ?? { ...row, value: 0 };
    overtimeRow.value += Number(member.overtime ?? 0);
    overtime.set(report.id, overtimeRow);
    if (member.is_driver) driver.set(report.id, row);
  }
  for (const report of operators) {
    if (!inPeriod(report.report_date) || report.operator_name?.trim() !== employeeName.trim()) continue;
    operator.set(report.id, { ...baseRow(report), equipment: report.heavy_equipment });
  }
  const sort = (rows: HomeDetailRow[]) => rows.sort((a, b) => b.date.localeCompare(a.date) || a.shift.localeCompare(b.shift) || a.key.localeCompare(b.key));
  const workRows = sort([...work.values()]);
  const overtimeRows = sort([...overtime.values()].filter(row => row.value !== 0));
  return {
    employeeName,
    from,
    through,
    rows: { work: workRows, overtime: overtimeRows, driver: sort([...driver.values()]), operator: sort([...operator.values()]) },
    totals: {
      dayCount: workRows.filter(row => row.shift === "day").length,
      nightCount: workRows.filter(row => row.shift === "night").length,
      dayOvertime: overtimeRows.filter(row => row.shift === "day").reduce((sum, row) => sum + row.value, 0),
      nightOvertime: overtimeRows.filter(row => row.shift === "night").reduce((sum, row) => sum + row.value, 0),
      driverCount: driver.size,
      operatorCount: operator.size,
    },
  };
}
