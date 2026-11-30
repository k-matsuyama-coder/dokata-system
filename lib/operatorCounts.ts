import { supabase } from "@/lib/supabase";
import { fetchAllRows } from "@/lib/fetchAllRows";

export async function fetchOperatorCounts(
  organizationId: string,
  yearMonth: string,
  signal: AbortSignal,
  throughDate?: string
): Promise<Map<string, number>> {
  const [year, month] = yearMonth.split("-").map(Number);

  const nextMonth = new Date(Date.UTC(year, month, 1))
    .toISOString()
    .slice(0, 10);

  const { data, error } = await fetchAllRows((from, to) => {
    let query = supabase
      .from("daily_reports")
      .select("id, operator_name")
      .eq("organization_id", organizationId)
      .eq("is_checked", true)
      .gte("report_date", `${yearMonth}-01`)
      .lt("report_date", nextMonth)
      .not("operator_name", "is", null);

    if (throughDate) {
      query = query.lte("report_date", throughDate);
    }

    return query
      .abortSignal(signal)
      .order("id", { ascending: true })
      .range(from, to);
  });

  if (error) throw error;

  const reportIdsByName = new Map<string, Set<string>>();

  for (const report of data ?? []) {
    const name = (report.operator_name ?? "").trim();
    if (!name) continue;

    const ids = reportIdsByName.get(name) ?? new Set<string>();

    ids.add(report.id);
    reportIdsByName.set(name, ids);
  }

  return new Map(
    Array.from(reportIdsByName, ([name, ids]) => [name, ids.size])
  );
}