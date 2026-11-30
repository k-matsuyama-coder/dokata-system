"use client";

import { fetchAllRows } from "@/lib/fetchAllRows";


import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { hasRole } from "@/app/types/auth";
import ExpenseMenuLink from "@/app/components/ExpenseMenuLink";
import { useAppRefresh } from "@/app/hooks/useAppRefresh";
import { withTimeout } from "@/lib/withTimeout";
import { fetchOperatorCounts } from "@/lib/operatorCounts";

type ReportRow = {
  id: string;
  report_date: string;
  site_name: string | null;
  shift_type: string | null;
};

type MemberRow = {
  overtime: number | null;
  is_driver: boolean | null;
  report_id: string;
};

type MemberRowWithReport = MemberRow & {
  daily_reports:
    | ReportRow
    | ReportRow[]
    | null;
};

type TodayScheduledMember = {
  assignment_id: string;
  assignments:
    | {
        site_name: string | null;
      }
    | {
        site_name: string | null;
      }[]
    | null;
};

type TodayReport = {
  site_name: string | null;
};

type AdminSummary = {
  todayReportCount: number;
  todayPlannedSiteCount: number;
  todayWorkerCount: number;
  monthlyPlannedLabor: number;
  monthlyActualLabor: number;
  monthlyTargetLabor: number;
  pendingItemRequests: number;
  returnItemRequests: number;
};

export default function HomePage() {
  const refreshVersion = useAppRefresh();
  const [homeRetryCount, setHomeRetryCount] = useState(0);
  const [employeeName, setEmployeeName] = useState("");
  const [role, setRole] = useState<string | null>(null);
  const [adminSummary, setAdminSummary] = useState<AdminSummary>({
    todayReportCount: 0,
    todayPlannedSiteCount: 0,
    todayWorkerCount: 0,
    monthlyPlannedLabor: 0,
    monthlyActualLabor: 0,
    monthlyTargetLabor: 0,
    pendingItemRequests: 0,
    returnItemRequests: 0,
  });
  const [dayCount, setDayCount] = useState(0);
const [nightCount, setNightCount] = useState(0);

const [dayOvertime, setDayOvertime] = useState(0);
const [nightOvertime, setNightOvertime] = useState(0);
const [totalVehicleCount, setTotalVehicleCount] = useState(0);
const [operatorCount, setOperatorCount] = useState(0);
const [licenseName, setLicenseName] = useState("");
const [licenseExpiryDate, setLicenseExpiryDate] = useState("");
const [licenseStatus, setLicenseStatus] = useState<"expired" | "warning" | "ok" | "">("");
const [licenseRemainingDays, setLicenseRemainingDays] = useState<number | null>(null);
const [impersonating, setImpersonating] = useState(false);
const [adminSummaryLoading, setAdminSummaryLoading] = useState(true);
const [adminSummaryError, setAdminSummaryError] = useState(false);
const [licenseLoading, setLicenseLoading] = useState(true);
const [licenseLoadError, setLicenseLoadError] = useState(false);
const [workSummaryLoading, setWorkSummaryLoading] = useState(true);
const [workSummaryError, setWorkSummaryError] = useState(false);

const getCurrentOrganization = async (
  token: string,
  signal: AbortSignal
) => {

  const res = await fetch("/api/current-organization", {
    method: "GET",
    signal,
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const result = await res.json();

  if (!res.ok) {
    console.error(result.error || "organization取得失敗");
    return null;
  }

  return {
    organizationId: result.organizationId as string | null,
    impersonating: Boolean(result.impersonating),
    isSuperAdmin: Boolean(result.isSuperAdmin),
  };
};


useEffect(() => {
  let active = true;
  const controller = new AbortController();

  const runTimedQuery = async <T,>(
    query: (signal: AbortSignal) => PromiseLike<T>,
    message: string
  ): Promise<T> => {
    const requestController = new AbortController();
  
    const abortRequest = () => {
      requestController.abort();
    };
  
    controller.signal.addEventListener("abort", abortRequest);
  
    try {
      if (controller.signal.aborted) {
        throw new Error("取得を中断しました。");
      }
  
      return await withTimeout(
        query(requestController.signal),
        15000,
        message
      );
    } finally {
      controller.signal.removeEventListener("abort", abortRequest);
      requestController.abort();
    }
  };

  setAdminSummaryError(false);
  setLicenseLoadError(false);
  setWorkSummaryError(false);

  const fetchHomeData = async () => {
    const {
      data: { session },
      error: sessionError,
    } = await withTimeout(
      supabase.auth.getSession(),
      15000,
      "ログイン情報の確認に時間がかかっています。"
    );
    
    if (!active) return;
    if (sessionError) throw sessionError;
      
      const user = session?.user;
      const token = session?.access_token;
      
      if (!user || !token) {
        window.location.href = "/login";
        return;
      }

      const cachedEmployeeName = window.sessionStorage.getItem(
        `nippo_employee_name:${user.id}`
      );
      
      const cachedEmployeeRole = window.sessionStorage.getItem(
        `nippo_employee_role:${user.id}`
      );
      
      if (cachedEmployeeName) {
        setEmployeeName(cachedEmployeeName);
      }
      
      if (cachedEmployeeRole) {
        setRole(cachedEmployeeRole);
      }
      
      const [currentOrganization, employeeResult] = await withTimeout(
        Promise.all([
          getCurrentOrganization(token, controller.signal),
      
          supabase
            .from("employees")
            .select(`
              id,
              name,
              role,
              must_change_password,
              organization_id,
              organizations (
                status
              )
            `)
            .eq("auth_user_id", user.id)
            .abortSignal(controller.signal)
            .single(),
        ]),
        15000,
        "会社・社員情報の取得に時間がかかっています。"
      );

      if (!active) return;
      
      if (!currentOrganization?.organizationId) {
        if (currentOrganization?.isSuperAdmin) {
          window.location.href = "/super-admin";
          return;
        }
      
        throw new Error("会社情報が取得できませんでした。");
      }
      
      const currentOrganizationId = currentOrganization.organizationId;
      const isImpersonating = currentOrganization.impersonating;
      
      setImpersonating(isImpersonating);
      
      const employee = employeeResult.data;
      const employeeError = employeeResult.error;

      if (
        employeeError ||
        !employee ||
        employee.organization_id !== currentOrganizationId
      ) {
        throw new Error(
          employeeError?.message ??
            "社員の会社情報を確認できませんでした。"
        );
      }
  
  if (employee.must_change_password) {
    window.location.href = "/change-password";
    return;
  }

  const resolvedEmployeeName =
  employee.name?.trim() || user.email || "ユーザー";

setEmployeeName(resolvedEmployeeName);
setRole(employee.role);

window.sessionStorage.setItem(
  `nippo_employee_name:${user.id}`,
  resolvedEmployeeName
);

window.sessionStorage.setItem(
  `nippo_employee_role:${user.id}`,
  employee.role
);

const organizationStatus = employee.organizations?.[0]?.status ?? null;

if (organizationStatus === "suspended" || organizationStatus === "cancelled") {
alert("現在この会社はご利用いただけません。管理者へお問い合わせください。");
await supabase.auth.signOut();
window.location.href = "/login";
return;
}

      const todayString = new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Tokyo",
      }).format(new Date());
      
      const monthStart = todayString.slice(0, 7) + "-01";
      
      if (hasRole(employee.role, "admin")) {
        void (async () => {
          try {
            const monthEnd = new Date(
              Date.UTC(
                Number(todayString.slice(0, 4)),
                Number(todayString.slice(5, 7)),
                0
              )
            )
              .toISOString()
              .slice(0, 10);
      
              const [
                { data: todayReports, error: todayReportsError },
                { data: todayScheduledMembers, error: scheduledMembersError },
                { data: plannedLaborTotal, error: dailyInfosError },
                { data: monthlyLaborTotal, error: monthlyReportsError },
                { count: pendingItemRequests, error: pendingRequestsError },
                { count: returnItemRequests, error: returnRequestsError },
              ] = await runTimedQuery(
                (signal) =>
                  Promise.all([
                    fetchAllRows((pageFrom, pageTo) => supabase
                      .from("daily_reports")
                      .select("site_name")
                      .eq("organization_id", currentOrganizationId)
                      .eq("report_date", todayString)
                      .abortSignal(signal)
.order("id", { ascending: true }).range(pageFrom, pageTo)),
              
                    fetchAllRows((pageFrom, pageTo) => supabase
                      .from("assignment_site_members")
                      .select(`
                        assignment_id,
                        assignments!inner (
                          site_name
                        )
                      `)
                      .eq("organization_id", currentOrganizationId)
                      .eq("work_date", todayString)
                      .abortSignal(signal)
.order("id", { ascending: true }).range(pageFrom, pageTo)),
              
                    supabase
                      .rpc("sum_planned_labor", {
                        p_organization_id: currentOrganizationId,
                        p_start_date: monthStart,
                        p_end_date: monthEnd,
                      })
                      .abortSignal(signal),
              
                    supabase
                      .rpc("sum_report_worker_count", {
                        p_organization_id: currentOrganizationId,
                        p_start_date: monthStart,
                        p_end_date: monthEnd,
                      })
                      .abortSignal(signal),
              
                    supabase
                      .from("item_requests")
                      .select("id", { count: "exact", head: true })
                      .eq("organization_id", currentOrganizationId)
                      .eq("status", "pending")
                      .abortSignal(signal),
              
                    supabase
                      .from("item_requests")
                      .select("id", { count: "exact", head: true })
                      .eq("organization_id", currentOrganizationId)
                      .eq("status", "return_requested")
                      .abortSignal(signal),
                  ]),
                "管理者集計の取得に時間がかかっています。"
              );

          if (!active) return;

          const summaryError =
          todayReportsError ??
          scheduledMembersError ??
          dailyInfosError ??
          monthlyReportsError ??
          pendingRequestsError ??
          returnRequestsError;

        if (summaryError) {
          throw summaryError;
        }

          const safeTodayReports =
  (todayReports ?? []) as TodayReport[];

const safeTodayScheduledMembers =
  (todayScheduledMembers ?? []) as unknown as TodayScheduledMember[];

const scheduledAssignmentSites = new Map<
  string,
  string | null
>();

safeTodayScheduledMembers.forEach((member) => {
  const assignment = Array.isArray(member.assignments)
    ? member.assignments[0]
    : member.assignments;

  if (!assignment) {
    return;
  }

  scheduledAssignmentSites.set(
    member.assignment_id,
    assignment.site_name
  );
});

const submittedSiteNames = new Set(
  safeTodayReports.map((report) => report.site_name)
);

const todayPlannedSiteCount = scheduledAssignmentSites.size;

const todayReportCount = Array.from(
  scheduledAssignmentSites.values()
).filter((siteName) =>
  submittedSiteNames.has(siteName)
).length;

const todayWorkerCount = safeTodayScheduledMembers.length;
      
const monthlyPlannedLabor = Number(plannedLaborTotal ?? 0);
      
const monthlyActualLabor = Number(monthlyLaborTotal ?? 0);
      
        setAdminSummary({
          todayReportCount: todayReportCount ?? 0,
todayPlannedSiteCount: todayPlannedSiteCount ?? 0,
todayWorkerCount: todayWorkerCount ?? 0,
          monthlyPlannedLabor,
          monthlyActualLabor,
          monthlyTargetLabor: monthlyPlannedLabor,
          pendingItemRequests: pendingItemRequests ?? 0,
returnItemRequests: returnItemRequests ?? 0,
        });
      } catch (error) {
        if (active) {
          console.error("管理者集計取得失敗:", error);
          setAdminSummaryError(true);
        }
      } finally {
        if (active) setAdminSummaryLoading(false);
      }
          })();
        } else {
          setAdminSummaryLoading(false);
        }

        if (!isImpersonating) {
          void (async () => {
            try {
              const { data: licenses, error } = await runTimedQuery(
                (signal) =>
                  supabase
                    .from("licenses")
                    .select("license_name, expiry_date")
                    .eq("employee_id", employee.id)
                    .order("created_at", { ascending: false })
                    .limit(1)
                    .abortSignal(signal),
                "免許情報の取得に時間がかかっています。"
              );

                if (!active) return;
        
              if (error) {
                throw error;
              }

              // 取得成功時は、未登録・期限未設定への変更も反映する
setLicenseName("");
setLicenseExpiryDate("");
setLicenseStatus("");
setLicenseRemainingDays(null);
        
              if (licenses && licenses.length > 0) {
                const license = licenses[0];
        
                setLicenseName(license.license_name ?? "");
                setLicenseExpiryDate(license.expiry_date ?? "");
        
                if (license.expiry_date) {
                  const today = new Date();
                  const expiry = new Date(license.expiry_date);
const diffTime = expiry.getTime() - today.getTime();
const diffDays = Math.ceil(
  diffTime / (1000 * 60 * 60 * 24)
);

setLicenseRemainingDays(diffDays);

if (diffDays < 0) {
  setLicenseStatus("expired");
} else if (diffDays <= 30) {
  setLicenseStatus("warning");
} else {
  setLicenseStatus("ok");
}
}
}
} catch (error) {
  if (active) {
    console.error("免許情報取得失敗:", error);
    setLicenseLoadError(true);
  }
} finally {
  if (active) setLicenseLoading(false);
}
})();
} else {
  setLicenseLoading(false);
}

void (async () => {
  try {
    const today = new Date();

    const [monthlyResult, operatorCounts] = await runTimedQuery(
      (signal) =>
        Promise.all([
          fetchAllRows((pageFrom, pageTo) =>
            supabase
              .from("report_members")
              .select(`
                overtime,
                is_driver,
                report_id,
                daily_reports!inner (
                  id,
                  report_date,
                  site_name,
                  shift_type
                )
              `)
              .eq("organization_id", currentOrganizationId)
              .eq("employee_name", employee.name)
              .eq("daily_reports.is_checked", true)
              .gte("daily_reports.report_date", monthStart)
              .lte("daily_reports.report_date", todayString)
              .abortSignal(signal)
              .order("id", { ascending: true })
              .range(pageFrom, pageTo)
          ),
          fetchOperatorCounts(
            currentOrganizationId,
            todayString.slice(0, 7),
            signal,
            todayString
          ),
        ]),
      "個人集計の取得に時間がかかっています。"
    );

    if (!active) return;
  
  if (monthlyResult.error) {
    throw monthlyResult.error;
  }
  
  const monthlyMemberRows =
    (monthlyResult.data ?? []) as unknown as MemberRowWithReport[];
  
  const getRelatedReport = (
    row: MemberRowWithReport
  ): ReportRow | null => {
    if (Array.isArray(row.daily_reports)) {
      return row.daily_reports[0] ?? null;
    }
  
    return row.daily_reports;
  };
  
  const memberRows: MemberRow[] = monthlyMemberRows.map((row) => ({
    overtime: row.overtime,
    is_driver: row.is_driver,
    report_id: row.report_id,
  }));
  
  const monthlyReports = monthlyMemberRows
    .map(getRelatedReport)
    .filter((report): report is ReportRow => report !== null);
  
  const reportRows = Array.from(
    new Map(
      monthlyReports.map((report) => [report.id, report])
    ).values()
  ).sort((a, b) => b.report_date.localeCompare(a.report_date));

      const reportMap = new Map<string, ReportRow>();
      (reportRows ?? []).forEach((report: ReportRow) => {
        reportMap.set(report.id, report);
      });

      const currentMonthMembers = memberRows.filter((row) => {
        const report = reportMap.get(row.report_id);
      
        return (
          report?.report_date?.slice(0, 7) === todayString.slice(0, 7)
        );
      });

      const daySet = new Set<string>();
const nightSet = new Set<string>();

let dayOver = 0;
let nightOver = 0;

currentMonthMembers.forEach((row) => {
  const report = reportMap.get(row.report_id);
  if (!report) return;

  const shift = report.shift_type;

  if (shift === "night") {
    nightSet.add(report.report_date);
    nightOver += Number(row.overtime ?? 0);
  } else {
    daySet.add(report.report_date);
    dayOver += Number(row.overtime ?? 0);
  }
});

setDayCount(daySet.size);
setNightCount(nightSet.size);

setDayOvertime(dayOver);
setNightOvertime(nightOver);

const driverReportIds = new Set(
  currentMonthMembers
    .filter((row) => row.is_driver)
    .map((row) => row.report_id)
);

setTotalVehicleCount(driverReportIds.size);
setOperatorCount(operatorCounts.get(employee.name.trim()) ?? 0);

} catch (error) {
  if (active) {
    console.error("個人集計取得失敗:", error);
    setWorkSummaryError(true);
  }
} finally {
  if (active) setWorkSummaryLoading(false);
}
  })();
    };

    void fetchHomeData().catch((error) => {
      controller.abort();

      if (!active) return;
  
      console.error("ホーム情報取得失敗:", error);
      setAdminSummaryError(true);
      setLicenseLoadError(true);
      setWorkSummaryError(true);
      setAdminSummaryLoading(false);
      setLicenseLoading(false);
      setWorkSummaryLoading(false);
    });
  
    return () => {
  active = false;
  controller.abort();
};
}, [refreshVersion, homeRetryCount]);

  const totalDays = dayCount + nightCount;
const totalOvertimeSum = dayOvertime + nightOvertime;

  return (
    <div
      style={{
        padding: 16,
        maxWidth: 760,
        margin: "0 auto",
        backgroundColor: "#f7f7f7",
        minHeight: "100vh",
      }}
    >

{(adminSummaryError || licenseLoadError || workSummaryError) && (
  <div
    role="alert"
    style={{
      marginBottom: 16,
      padding: 12,
      backgroundColor: "#fff3cd",
      borderRadius: 8,
    }}
  >
    <p style={{ margin: "0 0 8px" }}>
      一部の情報を更新できませんでした。通信状態を確認して再試行してください。
    </p>

    <button
      type="button"
      onClick={() => {
        setAdminSummaryError(false);
        setLicenseLoadError(false);
        setWorkSummaryError(false);
        setHomeRetryCount((count) => count + 1);
      }}
    >
      再試行
    </button>
  </div>
)}

      <div style={{ marginBottom: 20 }}>
        <p style={{ margin: "6px 0 0 0", color: "#555" }}>
        {employeeName || "ユーザー"} さん、お疲れさまです
          </p>

          {hasRole(role ?? "", "admin") && (
  <div
    style={{
      display: "grid",
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
      gap: 12,
      marginTop: 16,
      marginBottom: 20,
    }}
  >
    <AdminCard
  label="今日の日報"
  value={
    adminSummaryLoading
      ? "取得中..."
      : adminSummaryError
        ? "取得失敗"
        : `${adminSummary.todayReportCount}/${adminSummary.todayPlannedSiteCount}`
  }
  href="/admin/report-status"
/>
<AdminCard
  label="今日の稼働人数"
  value={
    adminSummaryLoading
      ? "取得中..."
      : adminSummaryError
        ? "取得失敗"
        : `${adminSummary.todayWorkerCount}人`
  }
  href="/assignments/month"
/>
<AdminCard
  label="今月予定人工"
  value={
    adminSummaryLoading
      ? "取得中..."
      : adminSummaryError
        ? "取得失敗"
        : `${adminSummary.monthlyPlannedLabor}`
  }
  href="/admin/analytics/monthly"
/>
<AdminCard
  label="進捗人工/終着人工"
  value={
    adminSummaryLoading
      ? "取得中..."
      : adminSummaryError
        ? "取得失敗"
        : `${adminSummary.monthlyActualLabor}/${adminSummary.monthlyTargetLabor}`
  }
  href="/admin/analytics/monthly"
/>
<AdminCard
  label="物品使用申請"
  value={
    adminSummaryLoading
      ? "取得中..."
      : adminSummaryError
        ? "取得失敗"
        : `${adminSummary.pendingItemRequests}件`
  }
  href="/admin/items/requests"
/>
<AdminCard
  label="返却確認待ち"
  value={
    adminSummaryLoading
      ? "取得中..."
      : adminSummaryError
        ? "取得失敗"
        : `${adminSummary.returnItemRequests}件`
  }
  href="/admin/items/requests"
/>
  </div>
)}
        
      </div>
  
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr",
          gap: 12,
          marginBottom: 20,
        }}
      >
        <Link
  href="/reports/new"
          style={{
            textDecoration: "none",
            backgroundColor: "#111",
            color: "#fff",
            padding: 16,
            borderRadius: 14,
            fontWeight: 700,
            textAlign: "center",
            boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
          }}
        >
                    ＋ 日報を登録
          </Link>

          <ExpenseMenuLink />
      </div>

      <div
  style={{
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: 12,
    marginBottom: 20,
  }}
>
  <a
    href="/admin/items/request"
    style={{
      textDecoration: "none",
      backgroundColor: "#fff",
      color: "#111",
      padding: 16,
      borderRadius: 14,
      fontWeight: 700,
      textAlign: "center",
      border: "1px solid #ddd",
      boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
    }}
  >
    物品使用申請
  </a>

  <a
    href="/admin/items/my-items"
    style={{
      textDecoration: "none",
      backgroundColor: "#fff",
      color: "#111",
      padding: 16,
      borderRadius: 14,
      fontWeight: 700,
      textAlign: "center",
      border: "1px solid #ddd",
      boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
    }}
  >
    貸出状況確認
  </a>
</div>
  
      <div
  style={{
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: 12,
    marginBottom: 20,
  }}
>
  <div
    style={{
      backgroundColor: "#fff",
      borderRadius: 16,
      padding: 16,
      border: "1px solid #e5e5e5",
      boxShadow: "0 4px 12px rgba(0,0,0,0.04)",
    }}
  >
    <p style={{ margin: 0, fontSize: 14, color: "#666" }}>稼働</p>
    <p style={{ margin: "8px 0 0 0", fontWeight: 800, fontSize: 18 }}>
  {workSummaryLoading
    ? "取得中..."
    : workSummaryError
      ? "取得失敗"
      : `合計 ${totalDays}日`}
</p>

{!workSummaryLoading && !workSummaryError && (
  <p style={{ margin: "4px 0 0 0", fontSize: 13, color: "#666" }}>
    昼 {dayCount} / 夜 {nightCount}
  </p>
)}
  </div>

  <div
    style={{
      backgroundColor: "#fff",
      borderRadius: 16,
      padding: 16,
      border: "1px solid #e5e5e5",
      boxShadow: "0 4px 12px rgba(0,0,0,0.04)",
    }}
  >
    <p style={{ margin: 0, fontSize: 14, color: "#666" }}>残業</p>
    <p style={{ margin: "8px 0 0 0", fontWeight: 800, fontSize: 18 }}>
  {workSummaryLoading
    ? "取得中..."
    : workSummaryError
      ? "取得失敗"
      : `合計 ${totalOvertimeSum}h`}
</p>

{!workSummaryLoading && !workSummaryError && (
  <p style={{ margin: "4px 0 0 0", fontSize: 13, color: "#666" }}>
    昼 {dayOvertime}h / 夜 {nightOvertime}h
  </p>
)}
  </div>

  <div
    style={{
      backgroundColor: "#fff",
      borderRadius: 16,
      padding: 16,
      border: "1px solid #e5e5e5",
      boxShadow: "0 4px 12px rgba(0,0,0,0.04)",
    }}
  >
    <p style={{ margin: 0, fontSize: 14, color: "#666" }}>運転回数</p>
    <p style={{ margin: "8px 0 0 0", fontWeight: 800, fontSize: 24 }}>
  {workSummaryLoading
    ? "取得中..."
    : workSummaryError
      ? "取得失敗"
      : `${totalVehicleCount}回`}
</p>
  </div>

  <div
    style={{
      backgroundColor: "#fff",
      borderRadius: 16,
      padding: 16,
      border: "1px solid #e5e5e5",
      boxShadow: "0 4px 12px rgba(0,0,0,0.04)",
    }}
  >
    <p style={{ margin: 0, fontSize: 14, color: "#666" }}>
      今月のオペレーター回数
    </p>

    <p
      style={{
        margin: "8px 0 0 0",
        fontWeight: 800,
        fontSize: 24,
      }}
    >
      {workSummaryLoading
        ? "取得中..."
        : workSummaryError
          ? "取得失敗"
          : `${operatorCount}回`}
    </p>
  </div>
</div>
  
{!impersonating && (
        <div
          style={{
            backgroundColor: "#fff",
            borderRadius: 18,
            padding: 18,
            border: "1px solid #e5e5e5",
            boxShadow: "0 6px 18px rgba(0,0,0,0.05)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 12,
            }}
          >
            <h2 style={{ margin: 0, fontSize: 20 }}>免許情報</h2>

            <span
              style={{
                fontSize: 13,
                fontWeight: 700,
                padding: "6px 10px",
                borderRadius: 999,
                backgroundColor:
                  licenseStatus === "expired"
                    ? "#ffe5e5"
                    : licenseStatus === "warning"
                    ? "#fff3cd"
                    : "#e8f5e9",
                color:
                  licenseStatus === "expired"
                    ? "red"
                    : licenseStatus === "warning"
                    ? "#b26a00"
                    : "green",
              }}
            >
              {licenseStatus === "expired"
                ? "期限切れ"
                : licenseStatus === "warning"
                ? "期限注意"
                : licenseStatus === "ok"
                ? "有効"
                : "未登録"}
            </span>
          </div>

          {licenseLoading ? (
  <p style={{ margin: 0, color: "#666" }}>取得中...</p>
) : licenseLoadError ? (
  <p style={{ margin: 0, color: "#b91c1c" }}>
    免許情報を取得できませんでした
  </p>
) : licenseName ? (
            <>
              <p style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                {licenseName}
              </p>
              <p style={{ margin: "8px 0 0 0", color: "#555" }}>
                期限: {licenseExpiryDate || "-"}
              </p>

              {licenseStatus === "expired" && (
                <p
                  style={{
                    margin: "10px 0 0 0",
                    color: "red",
                    fontWeight: 700,
                  }}
                >
                  ⚠️ 免許期限が切れています
                </p>
              )}

              {licenseStatus === "warning" && (
                <p
                  style={{
                    margin: "10px 0 0 0",
                    color: "#b26a00",
                    fontWeight: 700,
                  }}
                >
                  ⚠️ 免許期限が近づいています（あと{licenseRemainingDays}日）
                </p>
              )}

              {licenseStatus === "ok" && (
                <p
                  style={{
                    margin: "10px 0 0 0",
                    color: "green",
                    fontWeight: 700,
                  }}
                >
                  ✅ 免許は有効です
                </p>
              )}
            </>
          ) : (
            <p style={{ margin: 0, color: "#666" }}>
              免許は登録されていません
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function AdminCard({
  label,
  value,
  href,
}: {
  label: string;
  value: string;
  href: string;
}) {
  return (
    <a
      href={href}
      style={{
        backgroundColor: "#fff",
        border: "1px solid #ddd",
        borderRadius: 16,
        padding: 16,
        textDecoration: "none",
        color: "#111",
        boxShadow: "0 4px 12px rgba(0,0,0,0.04)",
      }}
    >
      <div style={{ fontSize: 13, color: "#666", fontWeight: 700 }}>
        {label}
      </div>
      <div style={{ marginTop: 8, fontSize: 24, fontWeight: 900 }}>
        {value}
      </div>
    </a>
  );
}