"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { fetchReportPhotos, REPORT_PHOTO_BUCKET, type ReportPhoto } from "@/lib/reportPhotos";

type Item = ReportPhoto & { url: string };
export default function ReportPhotoGallery({ reportId, organizationId }: { reportId: string; organizationId: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setItems([]); setError("");
    const load = async () => {
      try {
        const photos = await fetchReportPhotos(reportId, organizationId);
        if (!photos.length) return;
        const { data, error: urlError } = await supabase.storage.from(REPORT_PHOTO_BUCKET)
          .createSignedUrls(photos.map((photo) => photo.file_path), 3600);
        if (urlError || !data || data.length !== photos.length || data.some((item) => item.error || !item.signedUrl)) {
          throw new Error("写真の閲覧URLを取得できませんでした。");
        }
        if (active) setItems(photos.map((photo, index) => ({ ...photo, url: data[index].signedUrl })));
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "写真を取得できませんでした。");
      } finally { if (active) setLoading(false); }
    };
    void load();
    return () => { active = false; };
  }, [reportId, organizationId, retry]);

  return (
    <section aria-label="施工写真" style={{ margin: "16px 0", padding: 14, border: "1px solid #ddd", borderRadius: 12, background: "#fff" }}>
      <h3 style={{ marginTop: 0 }}>施工写真{!loading && !error ? `（${items.length}枚）` : ""}</h3>
      {loading ? <p role="status">写真を読み込み中…</p> : error ? <p role="alert" style={{ color: "#b91c1c" }}>{error}</p> : items.length === 0 ? <p>施工写真はありません。</p> : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
          {items.map((photo, index) => (
            <a key={photo.id} href={photo.url} target="_blank" rel="noopener noreferrer" style={{ color: "#2563eb", overflowWrap: "anywhere" }}>
              <img src={photo.url} alt={`施工写真 ${index + 1}`} onError={() => setError("写真を開けませんでした。「再読み込み」を押してください。")} style={{ width: "100%", height: 160, objectFit: "cover", borderRadius: 8 }} />
              <span style={{ fontSize: 12 }}>{photo.original_name || `施工写真 ${index + 1}`}（拡大）</span>
            </a>
          ))}
        </div>
      )}
      <button type="button" disabled={loading} onClick={() => setRetry((value) => value + 1)} style={{ marginTop: 12 }}>再読み込み</button>
    </section>
  );
}
