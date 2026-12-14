export const supportCategories = [
  "操作方法",
  "不具合",
  "機能の要望",
  "契約・その他",
] as const;

export type SupportInquiry = {
  id: string;
  organization_id: string;
  user_id: string;
  organization_name: string;
  user_name: string;
  category: string;
  subject: string;
  message: string;
  status: "pending" | "resolved";
  reply: string;
  created_at: string;
  updated_at: string;
};

export const supportPageSize = 20;

export function supportDate(value: string) {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}