"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
    EMPTY_REPORT_SEARCH,
    matchesReportSearch,
    type ReportSearchFilters,
  } from "@/lib/reportSearch";
import styles from "./ReportList.module.css";

function localReportDate(value: Date): string {
    return `${String(value.getFullYear()).padStart(4, "0")}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  }
  function parseMonth(month: string): Date {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("月の形式が不正です。");
    const date = new Date(2000, 0, 1, 12);
    date.setFullYear(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1);
    return date;
  }
  function shiftReportMonth(month: string, offset: number): string {
    const date = parseMonth(month);
    date.setMonth(date.getMonth() + offset);
    return localReportDate(date).slice(0, 7);
  }
  function buildReportCalendar(month: string): {date: string; day: number; inMonth: boolean}[] {
    const first = parseMonth(month);
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(start);
      day.setDate(start.getDate() + index);
      const date = localReportDate(day);
      return { date, day: day.getDate(), inMonth: date.slice(0, 7) === month };
    });
  }
  

type Props = {
  filters: ReportSearchFilters;
  reports: Record<string, unknown>[];
  loading: boolean;
  onApply: (filters: ReportSearchFilters) => void;
  onClose: () => void;
};

export default function ReportSearchModal({
    filters,
    reports,
    loading,
    onApply,
    onClose,
  }: Props) {
  const [draft, setDraft] = useState<ReportSearchFilters>({ ...filters });
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const prefix = useId();
  const [today] = useState(() => localReportDate(new Date()));
  const [month, setMonth] = useState(() => filters.from.slice(0, 7) || localReportDate(new Date()).slice(0, 7));
  const days = useMemo(() => buildReportCalendar(month), [month]);
  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const report of reports) {
      if (typeof report.report_date !== "string" || !matchesReportSearch(report, { keyword: draft.keyword, from: "", to: "" })) continue;
      result.set(report.report_date, (result.get(report.report_date) ?? 0) + 1);
    }
    return result;
  }, [reports, draft.keyword]);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = oldOverflow;
      previous?.focus();
    };
  }, []);

  if (typeof document === "undefined") return null;
  return createPortal(
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={`${prefix}-title`}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onClose();
      }}
    >
      <form onSubmit={event => {
        event.preventDefault();
        if (draft.from && draft.to && draft.from > draft.to) {
          setError("終了日は開始日以降を選択してください。");
          return;
        }
        onApply({ ...draft, keyword: draft.keyword.trim() });
      }}>
        <div className={styles.modalHeader}>
          <div><h2 id={`${prefix}-title`}>日報を検索</h2><p>キーワードや日付から絞り込めます。</p></div>
          <button className={styles.closeButton} type="button" onClick={onClose} aria-label="検索を閉じる">×</button>
        </div>
        <div className={styles.modalBody}>
          <label className={styles.field} htmlFor={`${prefix}-keyword`}>キーワード
            <input id={`${prefix}-keyword`} type="search" value={draft.keyword} placeholder="現場名、メンバー名、作業内容など" onChange={event => setDraft({ ...draft, keyword: event.target.value })} />
          </label>
          <p className={styles.help}>元請・運転手・オペレーター・重機・備考も検索できます。スペースで区切ると、すべての言葉を含む日報を表示します。</p>
          <section className={styles.calendar} aria-label="日報の日付を選択">
            <div className={styles.calendarNav}>
              <button autoFocus type="button" className={styles.monthButton} aria-label="前月" onClick={() => setMonth(value => shiftReportMonth(value, -1))}>‹</button>
              <h3 aria-live="polite">{Number(month.slice(0, 4))}年{Number(month.slice(5))}月</h3>
              <button type="button" className={styles.monthButton} aria-label="翌月" onClick={() => setMonth(value => shiftReportMonth(value, 1))}>›</button>
            </div>
            <div className={styles.calendarActions}>
              <button type="button" onClick={() => setMonth(today.slice(0, 7))}>今月へ</button>
              <button type="button" onClick={() => setDraft({ ...draft, from: "", to: "" })}>日付を指定しない</button>
            </div>
            <div className={styles.calendarGrid}>
              {["日", "月", "火", "水", "木", "金", "土"].map((label, index) => <div key={label} className={`${styles.weekday} ${index === 0 ? styles.sunday : index === 6 ? styles.saturday : ""}`}>{label}</div>)}
              {days.map((day, index) => {
                const count = counts.get(day.date) ?? 0;
                return <button type="button" key={day.date} disabled={!day.inMonth}
                  className={`${styles.calendarDay} ${day.inMonth ? "" : styles.outsideMonth} ${index % 7 === 0 ? styles.sunday : index % 7 === 6 ? styles.saturday : ""} ${draft.from === day.date ? styles.selectedDay : ""}`}
                  aria-pressed={draft.from === day.date}
                  aria-current={today === day.date ? "date" : undefined}
                  aria-label={`${day.date}${loading ? "" : `、日報${count}件`}`}
                  onClick={() => setDraft({ ...draft, from: draft.from === day.date ? "" : day.date, to: draft.from === day.date ? "" : day.date })}>
                  <span>{day.day}</span>
                  {!loading && count > 0 && day.inMonth && <small className={styles.dayCount}>{count}件</small>}
                </button>;
              })}
            </div>
            <p className={styles.selection} role="status">{draft.from ? `選択中：${draft.from.replaceAll("-", "/")}` : "日付指定なし：すべての日報から検索"}</p>
            <p className={styles.help}>{loading ? "日報の件数を読み込み中…" : "件数は、キーワードに一致する日報の数です。"} 日付をもう一度押すと選択を解除できます。</p>
          </section>

          {error && <p className={styles.error} role="alert">{error}</p>}
        </div>
        <div className={styles.modalFooter}>
          <button className={styles.resetButton} type="button" onClick={() => { setDraft({ ...EMPTY_REPORT_SEARCH }); setError(""); }}>条件をクリア</button>
          <button className={styles.searchButton} type="submit">この条件で検索</button>
        </div>
      </form>
    </dialog>, document.body
  );
}
