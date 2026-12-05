"use client";

import Link from "next/link";
import ReportPhotosButton from "@/app/components/reports/ReportPhotosButton";
import styles from "./ReportSummaryCard.module.css";

type Props = { report: Record<string, unknown> };
function text(value: unknown): string {
  return typeof value === "string" && value.trim() ? value.trim() : "—";
}
function number(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}
function formatted(value: unknown): string {
  const result = number(value);
  return result === null ? "—" : result.toLocaleString("ja-JP", { maximumFractionDigits: 2 });
}
function names(value: unknown): string[] {
  return typeof value === "string" ? value.split(/[,、，\n]+/).map(name => name.trim()).filter(Boolean) : [];
}
function dateLabel(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return text(value);
  const [year, month, day] = value.split("-").map(Number);
  return `${year}/${String(month).padStart(2,"0")}/${String(day).padStart(2,"0")}（${["日","月","火","水","木","金","土"][new Date(year,month-1,day).getDay()]}）`;
}
function time(value: unknown): string {
  return typeof value === "string" && value ? value.slice(0,5) : "—";
}
function memberRows(report: Record<string, unknown>) {
  const result = new Map<string,{name: string; labor: number | null; overtime: number | null}>();
  if (Array.isArray(report.member_details)) {
    for (const entry of report.member_details) {
      if (!entry || typeof entry !== "object") continue;
      const row = entry as Record<string, unknown>;
      if (typeof row.name !== "string" || !row.name.trim()) continue;
      const name = row.name.trim();
      result.set(name, { name, labor: number(row.labor), overtime: number(row.overtime) });
    }
  }
  for (const name of names(report.members)) {
    if (!result.has(name)) result.set(name,{name,labor:null,overtime:null});
  }
  return [...result.values()];
}

export default function ReportSummaryCard({ report }: Props) {
  const id = String(report.id ?? "");
  const members = memberRows(report);
  const drivers = new Set(names(report.driver_name));
  const operators = new Set(names(report.operator_name));
  const overtime = number(report.overtime_minutes);
  const costs = [
    ["本体", report.expressway_main, report.parking_main],
    ["2次請け", report.expressway_secondary, report.parking_secondary],
    ["下請け", report.expressway_subcontract, report.parking_subcontract],
  ] as const;
  const expressway = costs.reduce((sum,row) => sum + (number(row[1]) ?? 0),0);
  const parking = costs.reduce((sum,row) => sum + (number(row[2]) ?? 0),0);

  return (
    <article className={styles.card}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <div className={styles.topline}>
            <time dateTime={typeof report.report_date === "string" ? report.report_date : undefined}>{dateLabel(report.report_date)}</time>
            <span className={report.shift_type === "night" ? styles.night : styles.day}>{report.shift_type === "night" ? "夜勤" : report.shift_type === "day" ? "昼勤" : "勤務帯未登録"}</span>
          </div>
          <h2>{text(report.site_name)}</h2>
          <p className={styles.meta}>元請：{text(report.contractor_name)}<span>報告者：{text(report.worker_name)}</span></p>
        </div>
        <Link className={styles.edit} href={`/reports/${id}/edit`}>編集</Link>
      </header>

      <dl className={styles.metrics}>
        <div><dt>勤務時間</dt><dd>{time(report.start_time)}<small>〜</small>{time(report.end_time)}</dd></div>
        <div><dt>合計人工</dt><dd>{formatted(report.worker_count)}<small>人工</small></dd></div>
        <div><dt>残業</dt><dd>{formatted(overtime === null ? null : overtime / 60)}<small>時間</small></dd></div>
        <div><dt>車両</dt><dd>{formatted(report.vehicle_count)}<small>台</small></dd></div>
      </dl>

      <div className={styles.work}><span>作業内容</span><p>{text(report.work_description)}</p></div>
      <dl
        className={styles.roles}
        style={{ gridTemplateColumns: "minmax(0, 1fr)" }}
      >
        <div>
          <dt>
            メンバー{members.length > 0 ? `（${members.length}人）` : ""}
          </dt>
          <dd>
            <div className={styles.tags}>
              {members.length > 0
                ? members.map((member) => (
                    <span key={member.name}>{member.name}</span>
                  ))
                : "—"}
            </div>
          </dd>
        </div>

        <div>
          <dt>運転手</dt>
          <dd>
            <div className={styles.tags}>
              {drivers.size > 0
                ? [...drivers].map((name) => (
                    <span key={name}>{name}</span>
                  ))
                : "—"}
            </div>
          </dd>
        </div>
      </dl>

      <details className={styles.details}>
        <summary>詳しく見る <span>メンバー・経費・燃料・備考・施工写真</span></summary>
        <div className={styles.expanded}>
        <section className={styles.fullWidth}>
            <h3>車両・重機</h3>
            <dl className={styles.roles} style={{ margin: 0 }}>
              <div>
                <dt>運転手</dt>
                <dd>{text(report.driver_name)}</dd>
              </div>
              <div>
                <dt>オペレーター</dt>
                <dd>{text(report.operator_name)}</dd>
              </div>
              <div>
                <dt>使用重機</dt>
                <dd>{text(report.heavy_equipment)}</dd>
              </div>
            </dl>
          </section>
          <section className={styles.fullWidth}><h3>作業内容</h3><p className={styles.pre}>{text(report.work_description)}</p></section>
          <section className={styles.fullWidth}>
            <h3>メンバー {members.length ? `（${members.length}人）` : ""}</h3>
            {members.length ? <div className={styles.tableWrap}><table className={styles.table}>
              <thead><tr><th scope="col">名前</th><th scope="col">人工</th><th scope="col">残業</th><th scope="col">担当</th></tr></thead>
              <tbody>{members.map(member => <tr key={member.name}><th scope="row">{member.name}</th><td>{formatted(member.labor)}</td><td>{formatted(member.overtime)}時間</td><td><div className={styles.tags}>{drivers.has(member.name) && <span>運転手</span>}{operators.has(member.name) && <span>オペレーター</span>}{!drivers.has(member.name) && !operators.has(member.name) && "—"}</div></td></tr>)}</tbody>
            </table></div> : <p className={styles.pre}>メンバーは登録されていません。</p>}
            <p className={styles.hint}>人工・残業が「—」の項目は、個別の記録がありません。</p>
          </section>
          <section className={styles.fullWidth}>
            <h3>経費</h3>
            <div className={styles.tableWrap}><table className={styles.table}>
              <thead><tr><th scope="col">区分</th><th scope="col">高速料金</th><th scope="col">駐車場料金</th></tr></thead>
              <tbody>{costs.map(([label,highway,park]) => <tr key={label}><th scope="row">{label}</th><td>¥{formatted(highway ?? 0)}</td><td>¥{formatted(park ?? 0)}</td></tr>)}</tbody>
              <tfoot><tr><th scope="row">合計</th><td>¥{formatted(expressway)}</td><td>¥{formatted(parking)}</td></tr></tfoot>
            </table></div>
          </section>
          <section><h3>燃料</h3><dl className={styles.fuel}><div><dt>ガソリン</dt><dd>{formatted(report.fuel_gasoline)} L</dd></div><div><dt>軽油</dt><dd>{formatted(report.fuel_diesel)} L</dd></div></dl></section>
          <section><h3>備考</h3><p className={styles.pre}>{text(report.note)}</p></section>
          {typeof report.organization_id === "string" && id && <section className={styles.fullWidth}><h3>施工写真</h3><ReportPhotosButton reportId={id} organizationId={report.organization_id} /></section>}
        </div>
      </details>
    </article>
  );
}
