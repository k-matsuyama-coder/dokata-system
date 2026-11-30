"use client";

import { fetchAllRows } from "@/lib/fetchAllRows";
import DailyReportPrintButton from "./DailyReportPrintButton";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import BackButton from "@/app/components/BackButton";
import { hasRole } from "@/app/types/auth";
import { getJapanDate } from "@/lib/japanDate";

type Report = {
  id: string;
  report_date: string;
  contractor_name: string | null;
  worker_name: string | null;
  report_members: {
    overtime: number | null;
  }[] | null;
  manager_name?: string | null;
  site_name: string | null;
  shift_type: string | null;
  start_time: string | null;
  end_time: string | null;
  work_description: string | null;
  members: string | null;
  vehicle_count: number | null;
  driver_name: string | null;
  note: string | null;
  expressway_main: number | null;
  parking_main: number | null;
  is_checked: boolean | null;
  has_update: boolean;
  content_revision: number;
  worker_count: number | null;
overtime_minutes: number | null;
organization_id: string;

expressway_secondary: number | null;
expressway_subcontract: number | null;

parking_secondary: number | null;
parking_subcontract: number | null;

heavy_equipment: string | null;
operator_name: string | null;
};

type AssignmentMember = {
  assignment_id: string;
  work_date: string;
};

type MonthDayStatus = {
  day: number;
  dateString: string;
  totalSites: number;
  checkedSites: number;
  status: "green" | "red" | "gray";
};

type AssignmentDefinition = {
  id: string;
  site_name: string | null;
  contractor_name: string | null;
  shift_type: string | null;
};

function getDailyReportStatus(
  targetDate: string,
  reports: Report[],
  members: AssignmentMember[],
  assignments: AssignmentDefinition[]
) {
  const siteKey = (item: {
    site_name: string | null;
    contractor_name: string | null;
    shift_type: string | null;
  }) =>
    JSON.stringify([
      (item.site_name ?? "").trim(),
      (item.contractor_name ?? "").trim(),
      item.shift_type ?? "day",
    ]);

  const assignmentById = new Map(
    assignments.map((assignment) => [assignment.id, assignment])
  );

  const scheduledKeys = new Set<string>();

  for (const member of members) {
    if (member.work_date !== targetDate) continue;

    const assignment = assignmentById.get(member.assignment_id);

    scheduledKeys.add(
      assignment?.site_name?.trim()
        ? siteKey(assignment)
        : `unknown:${member.assignment_id}`
    );
  }

  const dailyReports = reports.filter(
    (report) => report.report_date === targetDate
  );

  const reportsBySite = new Map<string, Report[]>();

  for (const report of dailyReports) {
    if (!report.site_name?.trim()) continue;

    const key = siteKey(report);
    const group = reportsBySite.get(key) ?? [];

    group.push(report);
    reportsBySite.set(key, group);
  }

  let checkedSites = 0;

  for (const key of scheduledKeys) {
    const group = reportsBySite.get(key);

    if (
      group?.length &&
      group.every((report) => report.is_checked === true)
    ) {
      checkedSites += 1;
    }
  }

  const totalSites = scheduledKeys.size;

  const canPrint =
    totalSites > 0 &&
    checkedSites === totalSites &&
    dailyReports.length > 0 &&
    dailyReports.every((report) => report.is_checked === true);

  const status: "green" | "red" | "gray" =
    totalSites === 0 ? "gray" : canPrint ? "green" : "red";

  return { totalSites, checkedSites, canPrint, status };
}

function formatLocalDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export default function DailyReportAdminPage() {
  const [date, setDate] = useState(() => getJapanDate());

  const [reports, setReports] = useState<Report[]>([]);
  const [monthReports, setMonthReports] = useState<Report[]>([]);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  
  const [assignmentMembers, setAssignmentMembers] = useState<AssignmentMember[]>([]);

  const [assignmentDefinitions, setAssignmentDefinitions] =
    useState<AssignmentDefinition[]>([]);

  const selectedDayStatus = getDailyReportStatus(
    date,
    reports,
    assignmentMembers,
    assignmentDefinitions
  );

  const canPrint =
    selectedDayStatus.canPrint &&
    reports.every((report) => report.report_date === date);

  async function fetchReports(currentOrganizationId: string) {
    const firstDay = formatLocalDate(
      new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1)
    );
  
    const lastDay = formatLocalDate(
      new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0)
    );
  
    const reportsPromise = fetchAllRows((pageFrom, pageTo) => supabase
      .from("daily_reports")
      .select(
        `
          id,
          report_date,
          contractor_name,
          worker_name,
          site_name,
          shift_type,
          start_time,
          end_time,
          overtime_minutes,
          worker_count,
          vehicle_count,
          driver_name,
          work_description,
          members,
          note,
          expressway_main,
          expressway_secondary,
          expressway_subcontract,
          parking_main,
          parking_secondary,
          parking_subcontract,
          heavy_equipment,
          operator_name,
          is_checked,
          has_update,
          content_revision,
          organization_id,
          report_members (
            overtime
          )
        `
      )
      .eq("organization_id", currentOrganizationId)
      .gte("report_date", firstDay)
      .lte("report_date", lastDay)
      .order("report_date", { ascending: true })
      .order("created_at", { ascending: true })
.order("id", { ascending: true }).range(pageFrom, pageTo));
  
const assignmentsPromise = fetchAllRows((pageFrom, pageTo) => supabase
    .from("assignments")
    .select("id, site_name, contractor_name, shift_type, manager_name")
    .eq("organization_id", currentOrganizationId)
.order("id", { ascending: true }).range(pageFrom, pageTo));

const [reportResult, assignmentResult, memberResult] =
await Promise.all([
  reportsPromise,
  assignmentsPromise,
  (async () => {
    const collected: AssignmentMember[] = [];
    const pageSize = 1000;
    let offset = 0;

    while (true) {
      const { data, error } = await supabase
        .from("assignment_site_members")
        .select("assignment_id, work_date")
        .eq("organization_id", currentOrganizationId)
        .gte("work_date", firstDay)
        .lte("work_date", lastDay)
        .order("work_date", { ascending: true })
        .order("assignment_id", { ascending: true })
        .order("id", { ascending: true })
        .range(offset, offset + pageSize - 1);

      if (error) {
        return { data: null, error };
      }

      const pageRows = (data ?? []) as AssignmentMember[];
      collected.push(...pageRows);

      if (pageRows.length === 0) break;
      offset += pageRows.length;
    }

    return { data: collected, error: null };
  })(),
]);

if (reportResult.error) {
alert("日報取得失敗: " + reportResult.error.message);
return;
}

if (assignmentResult.error) {
alert("現場担当者の取得失敗: " + assignmentResult.error.message);
return;
}

if (memberResult.error) {
alert("予定現場取得失敗: " + memberResult.error.message);
return;
}

const data = reportResult.data;
const assignments = assignmentResult.data;

  const normalize = (value: string | null | undefined) =>
    (value ?? "").trim();

  const allReports: Report[] = (data ?? []).map((report) => {
    // 同じ営業所・現場名・昼夜の番割から担当者を取得
    const matches = (assignments ?? []).filter(
      (assignment) =>
        normalize(assignment.site_name) === normalize(report.site_name) &&
        normalize(assignment.contractor_name) ===
          normalize(report.contractor_name) &&
        (assignment.shift_type ?? "day") === (report.shift_type ?? "day")
    );

    const managerNames = [
      ...new Set(
        matches
          .map((assignment) => normalize(assignment.manager_name))
          .filter(Boolean)
      ),
    ];

    return {
      ...report,
      manager_name: managerNames.length === 1 ? managerNames[0] : null,
    };
  });
  
    setMonthReports(allReports);
    setReports(
      allReports.filter((report) => report.report_date === date)
    );
  
    setAssignmentMembers(memberResult.data ?? []);
    setAssignmentDefinitions(assignments ?? []);
}

useEffect(() => {
  let active = true;
  const controller = new AbortController();

  const checkAdminAndFetch = async () => {
    try {
      const { data, error } = await supabase.auth.getSession();

      if (error) throw error;
      if (!active) return;

      const session = data.session;

      if (!session) {
        window.location.href = "/login";
        return;
      }

      const response = await fetch("/api/current-organization", {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        signal: controller.signal,
      });

      const context = await response.json();

      if (!active) return;

      if (!response.ok || !context.organizationId) {
        throw new Error("会社情報が取得できません。");
      }

      if (!hasRole(context.role, "admin")) {
        alert("管理者のみ閲覧できます");
        window.location.href = "/home";
        return;
      }

      await fetchReports(context.organizationId);
    } catch (error) {
      if (active && !controller.signal.aborted) {
        alert(
          error instanceof Error
            ? error.message
            : "日報情報を取得できませんでした。"
        );
      }
    }
  };

  void checkAdminAndFetch();

  return () => {
    active = false;
    controller.abort();
  };
}, [date, calendarMonth]);

  const thStyle = {
    border: "1px solid #333",
    padding: 6,
    backgroundColor: "#f2f2f2",
    fontSize: 12,
    whiteSpace: "nowrap" as const,
    textAlign: "center" as const,
  };

  const monthDays = useMemo<MonthDayStatus[]>(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();

    return Array.from({ length: lastDay }, (_, i) => {
      const day = i + 1;

      const dateString =
        `${year}-${String(month + 1).padStart(2, "0")}` +
        `-${String(day).padStart(2, "0")}`;

      const { totalSites, checkedSites, status } =
        getDailyReportStatus(
          dateString,
          monthReports,
          assignmentMembers,
          assignmentDefinitions
        );

      return {
        day,
        dateString,
        totalSites,
        checkedSites,
        status,
      };
    });
  }, [
    calendarMonth,
    assignmentMembers,
    monthReports,
    assignmentDefinitions,
  ]);
  
  const firstDay = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth(),
    1
  );
  
  const startOffset = (firstDay.getDay() + 6) % 7;

  const tdStyle = {
    border: "1px solid #333",
    padding: 6,
    fontSize: 12,
    verticalAlign: "top" as const,
  };

  return (
    <div
  style={{
    width: "100%",
    padding: 16,
    boxSizing: "border-box",
  }}
>
<style>
        {`
          .daily-members-print {
            display: none;
          }

          @media print {
            @page {
              size: A4 landscape;
              margin: 8mm;
            }

            body {
              background: #fff;
            }

            .no-print,
            .app-navbar,
            .daily-members-screen {
              display: none !important;
            }

            .daily-members-print {
              display: block !important;
            }

            .daily-members-print > div {
              margin-bottom: 2px;
            }

            .print-area {
              width: 100% !important;
              margin: 0;
              padding: 0;
            }

            .print-area > div {
              overflow: visible !important;
            }

            .print-area table {
              width: 100% !important;
              min-width: 0 !important;
              table-layout: fixed;
              border-collapse: collapse;
              page-break-inside: auto;
            }

            .print-area th,
            .print-area td {
              width: auto;
              min-width: 0 !important;
              padding: 3px 2px !important;
              font-size: 8pt !important;
              line-height: 1.4;
              white-space: normal !important;
              overflow-wrap: anywhere;
              vertical-align: top;
            }

            .print-area th {
              width: 3%;
            }

            .print-area th:nth-child(2) {
              width: 5%;
            }

            .print-area th:nth-child(3) {
              width: 6%;
            }

            .print-area th:nth-child(4) {
              width: 4%;
            }

            .print-area th:nth-child(6) {
              width: 8%;
            }

            .print-area th:nth-child(8) {
              width: 5%;
            }

            .print-area th:nth-child(11) {
              width: 7%;
            }

            .print-area th:nth-child(12) {
              width: 9%;
            }

            .print-area th:nth-child(14),
            .print-area th:nth-child(16) {
              width: 4%;
            }

            .print-area th:nth-child(23) {
              width: 9%;
            }

            .print-area thead {
              display: table-header-group;
            }

            .print-area tr {
              break-inside: avoid;
              page-break-inside: avoid;
            }
          }
        `}
      </style>

      <div
  className="no-print"
  style={{
    width: "100%",
    marginBottom: 16,
  }}
>
        <BackButton />

        <h1>日別日報確認</h1>

        <div
  style={{
    background: "#fff",
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    border: "1px solid #ddd",
  }}
>
  <div
    style={{
      display: "flex",
      justifyContent: "space-between",
      marginBottom: 12,
      alignItems: "center",
    }}
  >
    <button
      onClick={() =>
        setCalendarMonth(
          new Date(
            calendarMonth.getFullYear(),
            calendarMonth.getMonth() - 1,
            1
          )
        )
      }
    >
      ◀ 前月
    </button>

    <strong>
      {calendarMonth.getFullYear()}年
      {calendarMonth.getMonth() + 1}月
    </strong>

    <button
      onClick={() =>
        setCalendarMonth(
          new Date(
            calendarMonth.getFullYear(),
            calendarMonth.getMonth() + 1,
            1
          )
        )
      }
    >
      翌月 ▶
    </button>
  </div>

  <div
    style={{
      display: "grid",
      gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
gap: 4,
width: "100%",
      marginBottom: 8,
      fontWeight: 700,
      textAlign: "center",
    }}
  >
    <div>月</div>
    <div>火</div>
    <div>水</div>
    <div>木</div>
    <div>金</div>
    <div style={{ color: "#2563eb" }}>土</div>
    <div style={{ color: "#dc2626" }}>日</div>
  </div>

  <div
  style={{
    display: "grid",
    gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
    gap: 4,
    width: "100%",
  }}
>
    {Array.from({ length: startOffset }).map((_, index) => (
      <div key={`empty-${index}`} />
    ))}

    {monthDays.map((day) => (
      <button
        key={day.dateString}
        onClick={() => setDate(day.dateString)}
        style={{
          minWidth: 0,
          width: "100%",
          boxSizing: "border-box",
          borderRadius: 8,
          padding: "6px 2px",
          background:
            day.status === "green"
              ? "#dcfce7"
              : day.status === "red"
                ? "#fee2e2"
                : "#e5e7eb",
          cursor: "pointer",
          border:
            day.dateString === date
              ? "3px solid #2563eb"
              : day.dateString === getJapanDate()
                ? "2px solid #16a34a"
                : "1px solid #ddd",
        }}
      >
        <div style={{ fontWeight: 800 }}>{day.day}</div>

        <div
          style={{
            fontSize: 12,
            marginTop: 4,
          }}
        >
                    {day.checkedSites}/{day.totalSites}
        </div>

        {monthReports.some(
          (report) =>
            report.report_date === day.dateString &&
            report.has_update
        ) && (
          <div
            style={{
              marginTop: 4,
              fontSize: 11,
              fontWeight: 700,
              color: "#b45309",
              background: "#fef3c7",
              borderRadius: 4,
            }}
          >
            更新あり
          </div>
        )}
      </button>
    ))}
  </div>

  <div
    style={{
      marginTop: 12,
      display: "flex",
      gap: 12,
      fontSize: 13,
    }}
  >
    <span>🟢 全確認済み</span>
    <span>🔴 未確認あり</span>
    <span>⚪ 現場なし</span>
  </div>
</div>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            style={{
              padding: 10,
              border: "1px solid #ccc",
              borderRadius: 8,
              fontSize: 16,
            }}
          />

<DailyReportPrintButton
  canPrint={canPrint}
  reports={reports}
  onCleared={(cleared) => {
    const revisions = new Map(
      cleared.map((item) => [
        `${item.organization_id}:${item.id}`,
        item.content_revision,
      ])
    );

    const applyCleared = (items: Report[]) =>
      items.map((item) =>
        revisions.get(`${item.organization_id}:${item.id}`) ===
        item.content_revision
          ? { ...item, has_update: false }
          : item
      );

    setReports(applyCleared);
    setMonthReports(applyCleared);
  }}
/>
        </div>
      </div>

      <div
  className="print-area"
  style={{
    width: "100%",
  }}
>
        <h2 style={{ textAlign: "center", marginBottom: 12 }}>
          日報確認表　{date}
        </h2>

        <div
  style={{
    overflowX: "auto",
    width: "100%",
  }}
>
  <table
    style={{
      width: "100%",
      borderCollapse: "collapse",
      backgroundColor: "#fff",
      minWidth: 2200,
    }}
  >
          <thead>
          <tr>
  <th style={thStyle}>確認</th>
  <th style={thStyle}>日付</th>
  <th style={thStyle}>営業所</th>
  <th style={thStyle}>担当職員</th>
  <th style={thStyle}>昼/夜</th>
  <th style={thStyle}>現場名</th>
  <th style={thStyle}>稼働人員</th>
  <th style={thStyle}>稼働時間</th>
  <th style={thStyle}>残業</th>
  <th style={thStyle}>作業員数</th>
  <th style={thStyle}>工事内容</th>
  <th style={thStyle}>メンバー</th>
  <th style={thStyle}>車両台数</th>
  <th style={thStyle}>運転手</th>
  <th style={thStyle}>重機運転</th>
  <th style={thStyle}>OP</th>

  <th style={thStyle}>高速 本体</th>
  <th style={thStyle}>高速 出向</th>
  <th style={thStyle}>高速 下請</th>

  <th style={thStyle}>駐車 本体</th>
  <th style={thStyle}>駐車 出向</th>
  <th style={thStyle}>駐車 下請</th>

  <th style={thStyle}>備考</th>
</tr>
          </thead>

          <tbody>
            {reports.length === 0 ? (
              <tr>
                <td style={tdStyle} colSpan={23}>
                  この日の日報はありません
                </td>
              </tr>
            ) : (
              reports.map((report) => (
                <tr key={report.id}>
  <td style={{ ...tdStyle, textAlign: "center" }}>
    <input
      type="checkbox"
      checked={!!report.is_checked}
      onChange={async (e) => {
        const checked = e.target.checked;

        const { data: saved, error } = await supabase
          .from("daily_reports")
          .update({
            is_checked: checked,
          })
          .eq("organization_id", report.organization_id)
          .eq("id", report.id)
          .eq("content_revision", report.content_revision)
          .select("id, is_checked, has_update, content_revision")
          .maybeSingle();

        if (error) {
          alert("確認状態の保存に失敗しました: " + error.message);
          return;
        }

        if (!saved) {
          alert(
            "この日報は変更されたか、確認状態を保存できませんでした。最新の内容を取得します。内容を確認してから、もう一度チェックしてください。"
          );
          await fetchReports(report.organization_id);
          return;
        }

        setReports((prev) =>
          prev.map((item) =>
            item.id === saved.id
              ? { ...item, ...saved }
              : item
          )
        );

        setMonthReports((prev) =>
          prev.map((item) =>
            item.id === saved.id
              ? { ...item, ...saved }
              : item
          )
        );
      }}
    />
  </td>

  <td style={tdStyle}>{report.report_date}</td>

  <td style={tdStyle}>
    {report.contractor_name || "-"}
  </td>

  <td style={tdStyle}>
  {report.manager_name || "-"}
  </td>

  <td style={tdStyle}>
    {report.shift_type === "night" ? "夜" : "昼"}
  </td>

  <td style={tdStyle}>
    {report.site_name || "-"}

    {report.has_update && (
      <div
        style={{
          marginTop: 4,
          padding: "2px 6px",
          display: "inline-block",
          borderRadius: 4,
          background: "#fef3c7",
          color: "#b45309",
          fontSize: 11,
          fontWeight: 700,
        }}
      >
        更新あり
      </div>
    )}
  </td>

  <td style={{ ...tdStyle, textAlign: "center" }}>
    {report.worker_count ?? 0}
  </td>

  <td style={tdStyle}>
    {report.start_time || "-"}〜{report.end_time || "-"}
  </td>

  <td style={{ ...tdStyle, textAlign: "center" }}>
  {(() => {
    const totalHours = (report.report_members ?? []).reduce(
      (total, member) => total + Number(member.overtime ?? 0),
      0
    );

    return `${Number(totalHours.toFixed(2))}時間`;
  })()}
</td>

  <td style={{ ...tdStyle, textAlign: "center" }}>
    {report.worker_count ?? 0}
  </td>

  <td style={tdStyle}>
    {report.work_description || "-"}
  </td>

  <td style={tdStyle}>
    <span className="daily-members-screen">
      {report.members || "-"}
    </span>

    <div className="daily-members-print">
      {report.members?.trim()
        ? report.members
            .split(/[,、，\r\n]+/)
            .map((name) => name.trim())
            .filter(Boolean)
            .map((name, index) => (
              <div key={`${name}-${index}`}>{name}</div>
            ))
        : "-"}
    </div>
  </td>

  <td style={{ ...tdStyle, textAlign: "center" }}>
    {report.vehicle_count ?? 0}
  </td>

  <td style={tdStyle}>
    {report.driver_name || "-"}
  </td>

  <td style={tdStyle}>
    {report.heavy_equipment || "-"}
  </td>

  <td style={tdStyle}>
    {report.operator_name || "-"}
  </td>

  <td style={{ ...tdStyle, textAlign: "right" }}>
    ¥{Number(report.expressway_main ?? 0).toLocaleString()}
  </td>

  <td style={{ ...tdStyle, textAlign: "right" }}>
    ¥{Number(report.expressway_secondary ?? 0).toLocaleString()}
  </td>

  <td style={{ ...tdStyle, textAlign: "right" }}>
    ¥{Number(report.expressway_subcontract ?? 0).toLocaleString()}
  </td>

  <td style={{ ...tdStyle, textAlign: "right" }}>
    ¥{Number(report.parking_main ?? 0).toLocaleString()}
  </td>

  <td style={{ ...tdStyle, textAlign: "right" }}>
    ¥{Number(report.parking_secondary ?? 0).toLocaleString()}
  </td>

  <td style={{ ...tdStyle, textAlign: "right" }}>
    ¥{Number(report.parking_subcontract ?? 0).toLocaleString()}
  </td>

  <td style={tdStyle}>
    {report.note || "-"}
  </td>
</tr>
              ))
            )}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}