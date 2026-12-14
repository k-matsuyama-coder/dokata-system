import { requireSuperAdmin } from "@/app/api/_lib/auth";
import { supabaseAdmin } from "@/app/api/_lib/supabaseAdmin";
import { getJapanDate } from "@/lib/japanDate";
import type {
  DashboardContract,
  SuperAdminDashboard,
} from "@/lib/superAdminDashboard";

export const dynamic = "force-dynamic";

type ContractRow = {
  id: string;
  name: string;
  status: string | null;
  contract_end_date: string | null;
};

function toContracts(
  rows: ContractRow[],
  today: string
): DashboardContract[] {
  const todayTime = Date.parse(`${today}T00:00:00Z`);

  return rows.flatMap((row) => {
    if (!row.contract_end_date) return [];

    const endTime = Date.parse(
      `${row.contract_end_date}T00:00:00Z`
    );

    if (!Number.isFinite(endTime)) return [];

    return [{
      id: row.id,
      name: row.name,
      status: row.status,
      contract_end_date: row.contract_end_date,
      remaining_days: Math.round(
        (endTime - todayTime) / 86400000
      ),
    }];
  });
}

export async function GET(req: Request) {
  try {
    const { superAdminUser, error: authError } =
      await requireSuperAdmin(req);

    if (!superAdminUser) {
      return Response.json(
        { error: "運営管理者の権限が必要です。" },
        {
          status:
            authError === "Unauthorized" ? 401 : 403,
        }
      );
    }

    const today = getJapanDate();

    const deadlineDate = new Date(
      `${today}T00:00:00Z`
    );

    deadlineDate.setUTCDate(
      deadlineDate.getUTCDate() + 30
    );

    const deadline = deadlineDate
      .toISOString()
      .slice(0, 10);

    const contractFields =
      "id, name, status, contract_end_date";

    const [
      activeResult,
      trialResult,
      inquiryResult,
      expiringResult,
      expiredResult,
    ] = await Promise.all([
      supabaseAdmin
        .from("organizations")
        .select("id", {
          count: "exact",
          head: true,
        })
        .eq("status", "active"),

      supabaseAdmin
        .from("organizations")
        .select("id", {
          count: "exact",
          head: true,
        })
        .eq("status", "trial"),

      supabaseAdmin
        .from("support_inquiries")
        .select(
          "id, organization_name, user_name, category, subject, created_at",
          { count: "exact" }
        )
        .eq("status", "pending")
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .limit(5),

      supabaseAdmin
        .from("organizations")
        .select(contractFields, { count: "exact" })
        .in("status", ["active", "trial"])
        .gte("contract_end_date", today)
        .lte("contract_end_date", deadline)
        .order("contract_end_date", {
          ascending: true,
        })
        .order("id", { ascending: true })
        .limit(5),

      supabaseAdmin
        .from("organizations")
        .select(contractFields, { count: "exact" })
        .in("status", ["active", "trial"])
        .lt("contract_end_date", today)
        .order("contract_end_date", {
          ascending: true,
        })
        .order("id", { ascending: true })
        .limit(5),
    ]);

    for (const result of [
      activeResult,
      trialResult,
      inquiryResult,
      expiringResult,
      expiredResult,
    ]) {
      if (result.error) throw result.error;
    }

    const dashboard: SuperAdminDashboard = {
      today,

      counts: {
        active: activeResult.count ?? 0,
        trial: trialResult.count ?? 0,
        pendingInquiries: inquiryResult.count ?? 0,
        expiringContracts: expiringResult.count ?? 0,
        expiredContracts: expiredResult.count ?? 0,
      },

      pendingInquiries: inquiryResult.data ?? [],

      expiringContracts: toContracts(
        expiringResult.data ?? [],
        today
      ),

      expiredContracts: toContracts(
        expiredResult.data ?? [],
        today
      ),
    };

    return Response.json(dashboard, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(
      "運営ダッシュボード取得失敗",
      error
    );

    return Response.json(
      {
        error:
          "ダッシュボードを取得できませんでした。再読み込みしてください。",
      },
      { status: 500 }
    );
  }
}