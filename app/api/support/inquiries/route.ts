import { getBearerUser } from "@/app/api/_lib/auth";
import { supabaseAdmin } from "@/app/api/_lib/supabaseAdmin";
import {
  supportCategories,
  supportPageSize,
} from "@/lib/support";

export const dynamic = "force-dynamic";

const fields = [
  "id",
  "organization_id",
  "user_id",
  "organization_name",
  "user_name",
  "category",
  "subject",
  "message",
  "status",
  "reply",
  "created_at",
  "updated_at",
].join(", ");

async function account(req: Request) {
  const { user } = await getBearerUser(req);

  if (!user) {
    return {
      response: Response.json(
        { error: "ログインし直してください。" },
        { status: 401 }
      ),
    };
  }

  const { data: employee, error } = await supabaseAdmin
    .from("employees")
    .select("name, organization_id")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (error) throw error;

  if (!employee?.organization_id) {
    return {
      response: Response.json(
        { error: "会社情報を確認できません。" },
        { status: 403 }
      ),
    };
  }

  return { user, employee };
}

export async function GET(req: Request) {
  try {
    const access = await account(req);

    if (access.response) return access.response;

    const page = Number(
      new URL(req.url).searchParams.get("page") ?? 0
    );

    if (
      !Number.isSafeInteger(page) ||
      page < 0 ||
      page > 100000
    ) {
      return Response.json(
        { error: "ページ指定が不正です。" },
        { status: 400 }
      );
    }

    const { data, error, count } = await supabaseAdmin
      .from("support_inquiries")
      .select(fields, { count: "exact" })
      .eq("organization_id", access.employee.organization_id)
      .eq("user_id", access.user.id)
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
    console.error("問い合わせ履歴取得失敗", error);

    return Response.json(
      {
        error:
          "問い合わせを取得できませんでした。再読み込みしてください。",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const access = await account(req);

    if (access.response) return access.response;

    const body = await req.json().catch(() => null);

    if (
      !body ||
      typeof body.category !== "string" ||
      typeof body.subject !== "string" ||
      typeof body.message !== "string"
    ) {
      return Response.json(
        { error: "入力内容を確認してください。" },
        { status: 400 }
      );
    }

    const category = body.category.trim();
    const subject = body.subject.trim();
    const message = body.message.trim();

    if (
      !(supportCategories as readonly string[]).includes(category) ||
      !subject ||
      subject.length > 100 ||
      !message ||
      message.length > 5000
    ) {
      return Response.json(
        {
          error:
            "件名は100文字以内、内容は5,000文字以内で入力してください。",
        },
        { status: 400 }
      );
    }

    const { data: organization, error: organizationError } =
      await supabaseAdmin
        .from("organizations")
        .select("name")
        .eq("id", access.employee.organization_id)
        .single();

    if (organizationError) throw organizationError;

    const { error } = await supabaseAdmin
      .from("support_inquiries")
      .insert({
        organization_id: access.employee.organization_id,
        user_id: access.user.id,
        organization_name: organization.name ?? "",
        user_name: access.employee.name ?? "",
        category,
        subject,
        message,
      });

    if (error) throw error;

    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error("問い合わせ送信失敗", error);

    return Response.json(
      {
        error:
          "送信できませんでした。入力内容を残しています。再度お試しください。",
      },
      { status: 500 }
    );
  }
}