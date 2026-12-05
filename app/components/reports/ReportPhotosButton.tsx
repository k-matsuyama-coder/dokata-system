"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ReportPhotoGallery from "./ReportPhotoGallery";

export default function ReportPhotosButton({ reportId, organizationId }: { reportId: string; organizationId: string }) {
  const [open, setOpen] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); previous?.focus(); };
  }, [open]);
  return (
    <>
      <button type="button" className="no-print" onClick={() => setOpen(true)} style={{ display: "block", marginTop: 8, padding: "6px 10px", borderRadius: 6, border: "1px solid #ccc", background: "#fff", color: "#2563eb" }}>施工写真を見る</button>
      {open && createPortal(
        <div className="no-print" style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="施工写真" style={{ background: "#fff", borderRadius: 12, padding: 16, width: "100%", maxWidth: 760, maxHeight: "90vh", overflowY: "auto" }} onClick={(event) => event.stopPropagation()}>
            <button ref={closeButton} type="button" onClick={() => setOpen(false)} style={{ padding: "8px 16px" }}>閉じる</button>
            <ReportPhotoGallery reportId={reportId} organizationId={organizationId} />
          </div>
        </div>, document.body
      )}
    </>
  );
}
