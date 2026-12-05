import { supabase } from "@/lib/supabase";

export const REPORT_PHOTO_BUCKET = "report-photos";
export const MAX_REPORT_PHOTOS = 10;
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

export type PreparedReportPhoto = {
  id: string;
  originalName: string;
  blob: Blob;
};

export type ReportPhoto = {
  id: string;
  report_id: string;
  organization_id: string;
  file_path: string;
  original_name: string;
  uploaded: boolean;
  created_at: string;
};

export async function prepareReportPhoto(file: File): Promise<PreparedReportPhoto> {
  if (file.size === 0 || file.size > 25 * 1024 * 1024) {
    throw new Error(`${file.name}: 25MB以下の写真を選んでください。`);
  }
  if (!/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name) &&
      !["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"].includes(file.type)) {
    throw new Error(`${file.name}: 写真ファイルを選んでください。`);
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error(`${file.name}: 読み込めません。JPEG・PNG形式の写真でお試しください。`));
      image.src = url;
    });
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 60_000_000) {
      throw new Error(`${file.name}: 画像が大きすぎるか、読み込めません。`);
    }
    const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("写真を変換できませんでした。");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.7, 0.55]) {
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => result ? resolve(result) : reject(new Error("写真を変換できませんでした。")), "image/jpeg", quality);
      });
      if (blob.size > 0 && blob.size <= MAX_UPLOAD_BYTES && blob.type === "image/jpeg") {
        return { id: crypto.randomUUID(), originalName: file.name, blob };
      }
    }
    throw new Error(`${file.name}: 写真を3MB以下にできませんでした。別の写真でお試しください。`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function matchingBlob(a: Blob, b: Blob): Promise<boolean> {
  if (a.size !== b.size) return false;
  const [left, right] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]);
  const x = new Uint8Array(left), y = new Uint8Array(right);
  return x.every((value, index) => value === y[index]);
}

// 同じ写真IDで再試行するため、途中で通信が切れても重複登録しない。
export async function saveReportPhotos(
  reportId: string,
  organizationId: string,
  expectedUserId: string,
  photos: PreparedReportPhoto[],
  onProgress?: (saved: number, total: number) => void
): Promise<void> {
  if (photos.length > MAX_REPORT_PHOTOS) throw new Error("施工写真は最大10枚です。");
  if (photos.length === 0) return;
  if (new Set(photos.map((photo) => photo.id)).size !== photos.length) throw new Error("写真の選択を確認してください。");

  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user || auth.user.id !== expectedUserId) {
    throw new Error("ログインした利用者が変わっています。元の利用者でログインし直してください。");
  }

  const storage = supabase.storage.from(REPORT_PHOTO_BUCKET);
  onProgress?.(0, photos.length);
  for (let index = 0; index < photos.length; index += 1) {
    const photo = photos[index];
    if (photo.blob.type !== "image/jpeg" || photo.blob.size === 0 || photo.blob.size > MAX_UPLOAD_BYTES) {
      throw new Error(`${photo.originalName}: 保存できる写真ではありません。`);
    }
    const path = `${organizationId}/${reportId}/${photo.id}.jpg`;
    const { data: existing, error: readError } = await supabase
      .from("report_photos")
      .select("id, file_path, uploaded")
      .eq("id", photo.id)
      .eq("report_id", reportId)
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (readError) throw new Error(`写真の保存先を確認できません: ${readError.message}`);
    if (existing && existing.file_path !== path) throw new Error("写真の保存先が一致しません。");
    if (existing?.uploaded) {
      onProgress?.(index + 1, photos.length);
      continue;
    }
    if (!existing) {
      const { error } = await supabase.from("report_photos").insert({
        id: photo.id, report_id: reportId, organization_id: organizationId,
        created_by: expectedUserId, file_path: path,
        original_name: photo.originalName, uploaded: false,
      });
      if (error) throw new Error(`写真の保存先を作成できません: ${error.message}`);
    }

    const { error: uploadError } = await storage.upload(path, photo.blob, {
      contentType: "image/jpeg", upsert: false,
    });
    if (uploadError) {
      // 前回のアップロードが成功し、完了応答だけ失われた場合を確認する。
      const { data: stored, error: downloadError } = await storage.download(path);
      if (downloadError || !stored || !(await matchingBlob(stored, photo.blob))) {
        throw new Error(`${photo.originalName}: 写真を保存できません。${uploadError.message}`);
      }
    }
    const { data: saved, error: saveError } = await supabase.from("report_photos")
      .update({ uploaded: true })
      .eq("id", photo.id).eq("report_id", reportId).eq("organization_id", organizationId)
      .select("id").maybeSingle();
    if (saveError || !saved) throw new Error(`${photo.originalName}: 完了状態を保存できません。再試行してください。`);
    onProgress?.(index + 1, photos.length);
  }
}

export async function fetchReportPhotos(reportId: string, organizationId: string): Promise<ReportPhoto[]> {
  const { data, error } = await supabase.from("report_photos")
    .select("id, report_id, organization_id, file_path, original_name, uploaded, created_at")
    .eq("report_id", reportId).eq("organization_id", organizationId)
    .eq("uploaded", true)
    .order("created_at", { ascending: true }).order("id", { ascending: true });
  if (error) throw new Error(`施工写真を取得できません: ${error.message}`);
  return (data ?? []) as ReportPhoto[];
}
