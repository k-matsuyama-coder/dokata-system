"use client";

import { useMemo } from "react";
import Link from "next/link";
import styles from "./ReportAdmin.module.css";

export type AdminReportItem = {
  id: string;
  report_date: string;
  worker_name: string;
  site_name: string;
  shift_type: string | null;
};
type Props<T extends AdminReportItem> = {
  reports: T[];
  canDelete: boolean;
  isDeleting: boolean;
  onDelete: (report: T) => void;
};
function dateLabel(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value || "日付未登録";
  const [year, month, day] = value.split("-").map(Number);
  return `${year}年${month}月${day}日（${["日","月","火","水","木","金","土"][new Date(year, month-1, day).getDay()]}）`;
}

export default function AdminReportList<T extends AdminReportItem>({ reports, canDelete, isDeleting, onDelete }: Props<T>) {
  const groups = useMemo(() => {
    const result = new Map<string, T[]>();
    for (const report of reports) {
      const list = result.get(report.report_date) ?? [];
      list.push(report);
      result.set(report.report_date, list);
    }
    return [...result.entries()].sort(([a], [b]) => b.localeCompare(a));
  }, [reports]);

  const shift = (report: T) => <span className={report.shift_type === "night" ? styles.night : report.shift_type === "day" ? styles.day : styles.unknown}>
    {report.shift_type === "night" ? "夜勤" : report.shift_type === "day" ? "昼勤" : "未登録"}
  </span>;
  const actions = (report: T) => <div className={styles.rowActions}>
    <Link href={`/reports/${report.id}/edit`} className={styles.edit}>編集</Link>
    <button type="button" className={styles.deleteButton} disabled={!canDelete || isDeleting} onClick={() => onDelete(report)} aria-label={`${report.worker_name}・${report.site_name}の日報を削除`}>削除</button>
  </div>;

  return <div>
    <div className={styles.desktop}>
      <table className={styles.table}>
        <caption className={styles.srOnly}>日付別の日報管理一覧</caption>
        <thead><tr><th scope="col">日付</th><th scope="col">報告者</th><th scope="col">現場名</th><th scope="col">昼／夜</th><th scope="col">操作</th></tr></thead>
        {groups.map(([date, items]) => <tbody key={date}>
          <tr className={styles.dateGroup}><th colSpan={5} scope="rowgroup">{dateLabel(date)}<span>{items.length}件</span></th></tr>
          {items.map(report => <tr key={report.id} className={styles.reportRow}>
            <td className={styles.dateCell}>{report.report_date?.replaceAll("-", "/") || "—"}</td>
            <th scope="row" className={styles.worker}>{report.worker_name || "—"}</th>
            <td className={styles.site}>{report.site_name || "—"}</td>
            <td>{shift(report)}</td><td>{actions(report)}</td>
          </tr>)}
        </tbody>)}
      </table>
    </div>
    <div className={styles.mobile}>
      {groups.map(([date, items]) => <section key={date} className={styles.mobileGroup}>
        <h3 className={styles.mobileDate}>{dateLabel(date)}<span>{items.length}件</span></h3>
        {items.map(report => <article key={report.id} className={styles.mobileCard}>
          <div className={styles.mobileCardTop}><strong>{report.worker_name || "—"}</strong>{shift(report)}</div>
          <p>{report.site_name || "—"}</p>
          {actions(report)}
        </article>)}
      </section>)}
    </div>
  </div>;
}
