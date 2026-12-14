"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { HomeDetailKind, HomeWorkDetails } from "@/lib/homeWorkDetails";
import styles from "./HomeWorkSummary.module.css";

type Props = {
  loading: boolean;
  error: boolean;
  details: HomeWorkDetails | null;
  totalDays: number;
  totalOvertimeSum: number;
  dayCount: number;
  nightCount: number;
  dayOvertime: number;
  nightOvertime: number;
  driverCount: number;
  operatorCount: number;
};
const LABELS: Record<HomeDetailKind, string> = { work: "稼働", overtime: "残業", driver: "運転回数", operator: "オペレーター回数" };
const NOTES: Record<HomeDetailKind, string> = {
  work: "同じ日の昼・夜は、それぞれ1日として数えます。同じ勤務帯の複数現場は1日にまとめています。",
  overtime: "日報に登録された、自分の残業時間を表示しています。",
  driver: "運転手として登録された日報1件を1回として数えます。",
  operator: "オペレーターとして登録された日報1件を1回として数えます。",
};
const format = (value: number) => value.toLocaleString("ja-JP", { maximumFractionDigits: 2 });

export default function HomeWorkSummary(props: Props) {
  const [active, setActive] = useState<HomeDetailKind | null>(null);
  const ready = !props.loading && !props.error && props.details !== null;
  useEffect(() => { if (!ready) setActive(null); }, [ready]);
  const cards: { kind: HomeDetailKind; value: string; secondary?: string }[] = [
    { kind: "work", value: `合計 ${props.totalDays}日`, secondary: `昼 ${props.dayCount} / 夜 ${props.nightCount}` },
    { kind: "overtime", value: `合計 ${format(props.totalOvertimeSum)}h`, secondary: `昼 ${format(props.dayOvertime)}h / 夜 ${format(props.nightOvertime)}h` },
    { kind: "driver", value: `${props.driverCount}回` },
    { kind: "operator", value: `${props.operatorCount}回` },
  ];
  return <>
    <div className={styles.cards}>
      {cards.map(card => <button type="button" key={card.kind} className={styles.card} disabled={!ready} onClick={() => setActive(card.kind)} aria-label={`${LABELS[card.kind]}の内訳を見る`} aria-haspopup="dialog">
        <span className={styles.label}>{LABELS[card.kind]}</span>
        <strong className={styles.value}>{props.loading ? "取得中..." : props.error ? "取得失敗" : card.value}</strong>
        {ready && card.secondary && <span className={styles.secondary}>{card.secondary}</span>}
        {ready && <span className={styles.hint}>内訳を見る <span aria-hidden="true">›</span></span>}
      </button>)}
    </div>
    {active && ready && props.details && <WorkDetailDialog kind={active} details={props.details} onClose={() => setActive(null)} />}
  </>;
}

function WorkDetailDialog({ kind, details, onClose }: { kind: HomeDetailKind; details: HomeWorkDetails; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = "hidden";
    return () => { element.close(); document.body.style.overflow = overflow; previous?.focus(); };
  }, []);
  const rows = details.rows[kind];
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const unit = kind === "work" ? "日" : kind === "overtime" ? "時間" : "回";
  if (typeof document === "undefined") return null;
  return createPortal(<dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onClose();
    }}>
    <header className={styles.header}>
      <div><h2 id={titleId}>{LABELS[kind]}の内訳</h2><p>{details.employeeName}</p></div>
      <button autoFocus type="button" className={styles.close} onClick={onClose} aria-label="内訳を閉じる">×</button>
    </header>
    <div className={styles.body}>
      <p className={styles.period}>{details.from.replaceAll("-", "/")} 〜 {details.through.replaceAll("-", "/")}・確認済み日報</p>
      <div className={styles.total}><span>合計</span><strong>{format(total)}<small>{unit}</small></strong></div>
      <p className={styles.note}>{NOTES[kind]}</p>
      {rows.length ? <ul className={styles.rows}>
        {rows.map(row => <li key={row.key}>
          <div className={styles.rowTop}><time dateTime={row.date}>{row.date.replaceAll("-", "/")}</time><span className={row.shift === "night" ? styles.night : styles.day}>{row.shift === "night" ? "夜勤" : "昼勤"}</span><strong>{format(row.value)}<small>{unit}</small></strong></div>
          <div className={styles.sites}>{row.sites.map(site => <span key={site}>{site}</span>)}</div>
          {kind === "operator" && <p className={styles.equipment}>使用重機：{row.equipment?.trim() || "未登録"}</p>}
        </li>)}
      </ul> : <p className={styles.empty}>対象の記録はありません。</p>}
    </div>
    <footer className={styles.footer}><button type="button" onClick={onClose}>閉じる</button></footer>
  </dialog>, document.body);
}
