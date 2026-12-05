import { fetchAllRows } from "@/lib/fetchAllRows";
// app/api/public/assignments/[token]/route.ts

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

type ViewMode = "week" | "next3days";

type PublicLinkRow = {
  id: string;
  token: string;
  organization_id: string;
  expires_at: string;
  is_active: boolean;
  created_at: string;
  view_mode: ViewMode;
  base_date: string;
};

type OrganizationRow = {
  name: string | null;
};

type AssignmentRow = {
  id: string;
  contractor_name: string | null;
  group_key: string | null;
  site_name: string | null;
  shift_type: string | null;
  manager_name: string | null;
  contact_phone: string | null;
  address: string | null;
  meeting_time: string | null;
  sort_order: number | null;
  created_at: string;
};

type AssignmentSiteMemberRow = {
  assignment_id: string;
  employee_name: string;
  is_foreman: boolean | null;
  work_date: string;
};

type AssignmentDailyInfoRow = {
  assignment_id: string;
  work_date: string;
  detail: string | null;
  vehicle_names: string[] | null;
};

type AssignmentFileRow = {
  id: string;
  assignment_id: string;
  file_name: string;
  file_path: string;
};

type PublicAssignmentMember = {
  employee_name: string;
  is_foreman: boolean | null;
};

type PublicAssignmentFile = {
  id: string;
  file_name: string;
  file_url: string;
};

type PublicAssignmentRow = {
  assignment_id: string;
  contractor_name: string | null;
  group_key: string | null;
  site_name: string | null;
  shift_type: string | null;
  manager_name: string | null;
  contact_phone: string | null;
  address: string | null;
  meeting_time: string | null;
  detail: string | null;
  vehicle_names: string[];
  members: PublicAssignmentMember[];
  files: PublicAssignmentFile[];
};

type PublicAssignmentsDay = {
  event_text: string;
  date: string;
  label: string;
  assignments: PublicAssignmentRow[];
};

function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase environment variables are not configured");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function isExpired(expiresAt: string) {
  const expires = new Date(expiresAt);
  if (Number.isNaN(expires.getTime())) return true;
  return expires.getTime() <= Date.now();
}

function parseDate(value: string) {
  return new Date(`${value}T00:00:00`);
}

function formatDate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfWeek(date: Date) {
  const next = new Date(date);
  const day = next.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  next.setDate(next.getDate() + diff);
  return next;
}

function buildTargetDates(baseDate: string, viewMode: ViewMode) {
  const base = parseDate(baseDate);

  if (Number.isNaN(base.getTime())) {
    return [];
  }

  if (viewMode === "week") {
    const weekStart = startOfWeek(base);

    return Array.from({ length: 7 }, (_, index) => {
      const current = new Date(weekStart);
      current.setDate(weekStart.getDate() + index);
      return formatDate(current);
    });
  }

  return Array.from({ length: 3 }, (_, index) => {
    const current = new Date(base);
    current.setDate(base.getDate() + index + 1);
    return formatDate(current);
  });
}

function buildDayLabel(_date: string, index: number, viewMode: ViewMode) {
  if (viewMode === "next3days") {
    if (index === 0) return "明日";
    if (index === 1) return "明後日";
    if (index === 2) return "3日後";
  }

  return ["月", "火", "水", "木", "金", "土", "日"][index] ?? "";
}

function buildDailyInfoMap(rows: AssignmentDailyInfoRow[]) {
  const map = new Map<string, AssignmentDailyInfoRow>();

  for (const row of rows) {
    map.set(`${row.assignment_id}__${row.work_date}`, row);
  }

  return map;
}

function buildAssignmentsForDate(
  date: string,
  assignments: AssignmentRow[],
  members: AssignmentSiteMemberRow[],
  dailyInfoMap: Map<string, AssignmentDailyInfoRow>,
  filesByAssignmentId: Map<string, PublicAssignmentFile[]>
): PublicAssignmentRow[] {
  const membersByAssignment = new Map<string, PublicAssignmentMember[]>();

  for (const member of members) {
    if (member.work_date !== date) continue;

    const list = membersByAssignment.get(member.assignment_id) ?? [];
    list.push({
      employee_name: member.employee_name,
      is_foreman: member.is_foreman,
    });
    membersByAssignment.set(member.assignment_id, list);
  }

  for (const [assignmentId, list] of membersByAssignment.entries()) {
    const sorted = [...list].sort((a, b) => {
      if (a.is_foreman === b.is_foreman) return 0;
      return a.is_foreman ? -1 : 1;
    });

    membersByAssignment.set(assignmentId, sorted);
  }

  return assignments.map((assignment) => {
    const dailyInfo = dailyInfoMap.get(`${assignment.id}__${date}`);
  
    return {
      assignment_id: assignment.id,
      contractor_name: assignment.contractor_name,
      group_key: assignment.group_key,
      site_name: assignment.site_name,
      shift_type: assignment.shift_type,
      manager_name: assignment.manager_name,
      contact_phone: assignment.contact_phone,
      address: assignment.address,
      meeting_time: assignment.meeting_time,
      detail: dailyInfo?.detail ?? null,
      vehicle_names: dailyInfo?.vehicle_names ?? [],
      members: membersByAssignment.get(assignment.id) ?? [],
      files: filesByAssignmentId.get(assignment.id) ?? [],
    };
  });
}

function hasVisibleContent(assignment: PublicAssignmentRow) {
  const hasMembers = (assignment.members ?? []).length > 0;
  const hasDetail = Boolean(assignment.detail?.trim());

  return hasMembers || hasDetail;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;

    if (!token || typeof token !== "string") {
      return NextResponse.json(
        { ok: false, error: "公開トークンが不正です" },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    const { data: publicLink, error: publicLinkError } = await supabase
      .from("public_assignment_links")
      .select(
        "id, token, organization_id, expires_at, is_active, created_at, view_mode, base_date"
      )
      .eq("token", token)
      .maybeSingle<PublicLinkRow>();

    if (publicLinkError) {
      return NextResponse.json(
        { ok: false, error: "公開URL情報の取得に失敗しました" },
        { status: 500 }
      );
    }

    if (!publicLink) {
      return NextResponse.json(
        { ok: false, error: "公開URLが見つかりません" },
        { status: 404 }
      );
    }

    if (!publicLink.is_active) {
      return NextResponse.json(
        { ok: false, error: "この公開URLは無効化されています" },
        { status: 410 }
      );
    }

    if (isExpired(publicLink.expires_at)) {
      return NextResponse.json(
        { ok: false, error: "この公開URLの有効期限は切れています" },
        { status: 410 }
      );
    }

    const targetDates = buildTargetDates(
      publicLink.base_date,
      publicLink.view_mode ?? "next3days"
    );

    const { data: organization, error: organizationError } = await supabase
      .from("organizations")
      .select("name")
      .eq("id", publicLink.organization_id)
      .maybeSingle<OrganizationRow>();

    if (organizationError) {
      return NextResponse.json(
        { ok: false, error: "組織情報の取得に失敗しました" },
        { status: 500 }
      );
    }

    const [
      { data: assignments, error: assignmentsError },
      { data: members, error: membersError },
      { data: dailyInfos, error: dailyInfosError },
      { data: files, error: filesError },
      { data: dateMemos, error: dateMemosError },
    ] = await Promise.all([
      fetchAllRows((pageFrom, pageTo) => supabase
        .from("assignments")
        .select(
          "id, contractor_name, site_name, shift_type, manager_name, contact_phone, address, meeting_time, group_key, sort_order, created_at"
        )
        .eq("organization_id", publicLink.organization_id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true })
        .returns<AssignmentRow[]>()
.order("id", { ascending: true }).range(pageFrom, pageTo)),
    
      fetchAllRows((pageFrom, pageTo) => supabase
        .from("assignment_site_members")
        .select("assignment_id, employee_name, is_foreman, work_date")
        .eq("organization_id", publicLink.organization_id)
        .in("work_date", targetDates)
        .returns<AssignmentSiteMemberRow[]>()
.order("id", { ascending: true }).range(pageFrom, pageTo)),
    
        fetchAllRows((pageFrom, pageTo) => supabase
        .from("assignment_site_daily_infos")
        .select("assignment_id, work_date, detail, vehicle_names")
        .eq("organization_id", publicLink.organization_id)
        .in("work_date", targetDates)
        .returns<AssignmentDailyInfoRow[]>()
.order("id", { ascending: true }).range(pageFrom, pageTo)),

fetchAllRows((pageFrom, pageTo) => supabase
.from("assignment_files")
.select("id, assignment_id, file_name, file_path")
.eq("organization_id", publicLink.organization_id)
.returns<AssignmentFileRow[]>()
.order("id", { ascending: true }).range(pageFrom, pageTo)),

fetchAllRows((pageFrom, pageTo) => supabase
.from("assignment_date_memos")
.select("work_date, event_text")
.eq("organization_id", publicLink.organization_id)
.in("work_date", targetDates)
.order("work_date", { ascending: true })
.range(pageFrom, pageTo)),
    ]);

    if (assignmentsError || membersError || dailyInfosError || filesError || dateMemosError) {
      return NextResponse.json(
        {
          ok: false,
          error:
  assignmentsError?.message ??
  membersError?.message ??
  dailyInfosError?.message ??
  filesError?.message ??
  dateMemosError?.message ??
  "公開ページ用データの取得に失敗しました",
        },
        { status: 500 }
      );
    }

    const dailyInfoMap = buildDailyInfoMap(dailyInfos ?? []);

const assignmentFiles = files ?? [];

const { data: signedFiles, error: signedFilesError } =
  await supabase.storage
    .from("assignment-files")
    .createSignedUrls(
      assignmentFiles.map((file) => file.file_path),
      24 * 60 * 60
    );

if (signedFilesError) {
  return NextResponse.json(
    {
      ok: false,
      error: "添付ファイルURLの発行に失敗しました",
    },
    { status: 500 }
  );
}

const signedUrlByPath = new Map(
  (signedFiles ?? []).map((file) => [
    file.path,
    file.signedUrl,
  ])
);

const filesByAssignmentId = new Map<string, PublicAssignmentFile[]>();

for (const file of assignmentFiles) {
  const signedUrl = signedUrlByPath.get(file.file_path);

  if (!signedUrl) {
    continue;
  }

  const list = filesByAssignmentId.get(file.assignment_id) ?? [];

  list.push({
    id: file.id,
    file_name: file.file_name,
    file_url: signedUrl,
  });

  filesByAssignmentId.set(file.assignment_id, list);
}

const eventsByDate = new Map(
  (dateMemos ?? []).map((memo) => [
    memo.work_date,
    memo.event_text ?? "",
  ])
);

const days: PublicAssignmentsDay[] = targetDates.map((date, index) => ({
  event_text: eventsByDate.get(date) ?? "",
  date,
      label: buildDayLabel(date, index, publicLink.view_mode ?? "next3days"),
      assignments: buildAssignmentsForDate(
        date,
        assignments ?? [],
        members ?? [],
        dailyInfoMap,
        filesByAssignmentId
      ),
    }));

    const visibleAssignmentIds = new Set(
      days.flatMap((day) =>
        day.assignments
          .filter((assignment) => hasVisibleContent(assignment))
          .map((assignment) => assignment.assignment_id)
      )
    );
    
    const filteredDays: PublicAssignmentsDay[] = days.map((day) => ({
      ...day,
      assignments: day.assignments.filter((assignment) =>
        visibleAssignmentIds.has(assignment.assignment_id)
      ),
    }));

    return NextResponse.json(
      {
        ok: true,
        shareTitle: "番割表",
        organizationName: organization?.name ?? null,
        expiresAt: publicLink.expires_at,
        createdAt: publicLink.created_at,
        viewMode: publicLink.view_mode ?? "next3days",
        baseDate: publicLink.base_date,
        days: filteredDays,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("public assignments route error", error);

    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}