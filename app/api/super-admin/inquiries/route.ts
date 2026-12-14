import { requireSuperAdmin } from "@/app/api/_lib/auth";
import { supabaseAdmin } from "@/app/api/_lib/supabaseAdmin";
import { supportPageSize } from "@/lib/support";

export const dynamic = "force-dynamic";

async function authorize(req: Request) {
  const { superAdminUser, error } =
    await requireSuperAdmin(req);

  if (!superAdminUser) {
    return Response.json(
      { error: "運営管理者の権限が必要です。" },
      {
        status: error === "Unauthorized" ? 401 : 403,
      }
    );
  }

  return null;
}

export async function GET(req: Request) {
  try {
    const denied = await authorize(req);

    if (denied) return denied;

    const params = new URL(req.url).searchParams;
    const page = Number(params.get("page") ?? 0);
    const status = params.get("status") ?? "pending";

    if (
      !Number.isSafeInteger(page) ||
      page < 0 ||
      page > 100000 ||
      !["pending", "resolved", "all"].includes(status)
    ) {
      return Response.json(
        { error: "検索条件が不正です。" },
        { status: 400 }
      );
    }

    let query = supabaseAdmin
      .from("support_inquiries")
      .select("*", { count: "exact" });

    if (status !== "all") {
      query = query.eq("status", status);
    }

    const { data, error, count } = await query
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(
        page * supportPageSize,
        (page + 1) * supportPageSize - 1
      );

    if (error) throw error;

    return Response.json({
      items: data ?? [],
      total: count ?? 0,
    });
  } catch (error) {
    console.error("運営問い合わせ取得失敗", error);

    return Response.json(
      { error: "問い合わせを取得できませんでした。" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const denied = await authorize(req);

    if (denied) return denied;

    const body = await req.json().catch(() => null);

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (
      !body ||
      typeof body.id !== "string" ||
      !uuidPattern.test(body.id) ||
      !["pending", "resolved"].includes(body.status) ||
      typeof body.reply !== "string" ||
      body.reply.trim().length > 5000 ||
      typeof body.updated_at !== "string" ||
      !Number.isFinite(Date.parse(body.updated_at))
    ) {
      return Response.json(
        {
          error:
            "入力内容を確認してください。回答は5,000文字以内です。",
        },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("support_inquiries")
      .update({
        status: body.status,
        reply: body.reply.trim(),
      })
      .eq("id", body.id)
      .eq("updated_at", body.updated_at)
      .select("id")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return Response.json(
        {
          error:
            "別の操作で更新されています。再読み込みして内容を確認してください。",
        },
        { status: 409 }
      );
    }

    return Response.json({ ok: true });
  } catch (error) {
    console.error("運営問い合わせ更新失敗", error);

    return Response.json(
      {
        error:
          "保存できませんでした。入力内容を残しています。",
      },
      { status: 500 }
    );
  }
}