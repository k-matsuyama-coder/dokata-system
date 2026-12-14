import { supabase } from "@/lib/supabase";

export async function supportRequest<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  if (error || !token) {
    throw new Error("ログインし直してください。");
  }

  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      result?.error ?? "通信に失敗しました。再度お試しください。"
    );
  }

  if (!result) {
    throw new Error(
      "応答を確認できませんでした。再読み込みしてください。"
    );
  }

  return result as T;
}