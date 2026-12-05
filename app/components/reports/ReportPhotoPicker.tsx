"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_REPORT_PHOTOS, prepareReportPhoto, type PreparedReportPhoto } from "@/lib/reportPhotos";

type Props = {
  photos: PreparedReportPhoto[];
  onChange: (photos: PreparedReportPhoto[]) => void;
  onPreparingChange: (preparing: boolean) => void;
  disabled?: boolean;
};

export default function ReportPhotoPicker({ photos, onChange, onPreparingChange, disabled = false }: Props) {
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState("");
  const [previews, setPreviews] = useState<{ id: string; url: string }[]>([]);
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    const items = photos.map((photo) => ({ id: photo.id, url: URL.createObjectURL(photo.blob) }));
    setPreviews(items);
    return () => { items.forEach((item) => URL.revokeObjectURL(item.url)); };
  }, [photos]);

  const add = async (files: File[]) => {
    if (disabled || busy.current || files.length === 0) return;
    setError("");
    if (photos.length + files.length > MAX_REPORT_PHOTOS) {
      setError("施工写真は最大10枚です。枚数を減らして選んでください。"); return;
    }
    busy.current = true; setPreparing(true); onPreparingChange(true);
    try {
      const added: PreparedReportPhoto[] = [];
      for (const file of files) added.push(await prepareReportPhoto(file));
      if (alive.current) onChange([...photos, ...added]);
    } catch (cause) {
      if (alive.current) setError(cause instanceof Error ? cause.message : "写真を準備できませんでした。");
    } finally {
      busy.current = false;
      if (alive.current) { setPreparing(false); onPreparingChange(false); }
    }
  };

  return (
    <section style={{ marginBottom: 20, border: "1px solid #ddd", borderRadius: 12, padding: 14 }}>
      <p style={{ fontWeight: 700, marginTop: 0 }}>施工写真（任意・最大10枚）</p>
      <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
        aria-label="施工写真を複数選択"
        disabled={disabled || preparing || photos.length >= MAX_REPORT_PHOTOS}
        onChange={(event) => { const files = Array.from(event.target.files ?? []); event.target.value = ""; void add(files); }} />
      <p style={{ fontSize: 13, color: "#555" }}>{preparing ? "写真を準備しています…" : `${photos.length}/10枚選択中。追加で選ぶこともできます。`}</p>
      <p style={{ fontSize: 12, color: "#666" }}>写真は日報の保存時に送信します。画面を再読み込みした場合、写真は選び直してください。</p>
      {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
        {photos.map((photo, index) => (
          <div key={photo.id}>
            {previews.find((p) => p.id === photo.id)?.url && <img src={previews.find((p) => p.id === photo.id)!.url} alt={`施工写真 ${index + 1}`} style={{ width: "100%", height: 130, objectFit: "cover", borderRadius: 8 }} />}
            <p style={{ fontSize: 12, overflowWrap: "anywhere", margin: "4px 0" }}>{photo.originalName}</p>
            <button type="button" disabled={disabled || preparing} onClick={() => onChange(photos.filter((item) => item.id !== photo.id))}>取り消す</button>
          </div>
        ))}
      </div>
    </section>
  );
}
