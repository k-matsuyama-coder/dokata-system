"use client";

import { useEffect, useRef, useState } from "react";
import {
  supportDate,
  supportPageSize,
  type SupportInquiry,
} from "@/lib/support";
import { supportRequest } from "@/lib/supportClient";
import styles from "@/app/components/Support.module.css";

type InquiryList = {
  items: SupportInquiry[];
  total: number;
};

function InquiryCard({
  item,
  onSaved,
}: {
  item: SupportInquiry;
  onSaved: () => void;
}) {
  const [reply, setReply] = useState(item.reply);
  const [status, setStatus] = useState(item.status);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const savingRef = useRef(false);

  async function save() {
    if (savingRef.current) return;

    savingRef.current = true;
    setSaving(true);
    setError("");

    try {
      await supportRequest(
        "/api/super-admin/inquiries",
        {
          method: "PATCH",
          body: JSON.stringify({
            id: item.id,
            reply,
            status,
            updated_at: item.updated_at,
          }),
        }
      );

      onSaved();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "保存できませんでした。"
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <article className={styles.card}>
      <div className={styles.row}>
        <span
          className={`${styles.badge} ${
            item.status === "resolved"
              ? styles.resolved
              : ""
          }`}
        >
          {item.status === "resolved"
            ? "対応済み"
            : "未対応"}
        </span>

        <time
          className={styles.muted}
          dateTime={item.created_at}
        >
          {supportDate(item.created_at)}
        </time>
      </div>

      <p className={styles.text}>
        <strong>
          {item.organization_name || "会社名未設定"}
        </strong>
        {" ／ "}
        {item.user_name || "氏名未設定"}
      </p>

      <p className={styles.muted}>
        {item.category}
      </p>

      <h2 className={styles.text}>
        {item.subject}
      </h2>

      <p className={styles.text}>
        {item.message}
      </p>

      <details>
        <summary>回答・対応状況を編集</summary>

        <div className={styles.reply}>
          <label className={styles.field}>
            利用者に表示する回答（5,000文字以内）
            <textarea
              className={styles.input}
              maxLength={5000}
              value={reply}
              disabled={saving}
              onChange={(event) =>
                setReply(event.target.value)
              }
            />
          </label>

          <label className={styles.field}>
            対応状況
            <select
              className={styles.input}
              value={status}
              disabled={saving}
              onChange={(event) =>
                setStatus(
                  event.target.value as SupportInquiry["status"]
                )
              }
            >
              <option value="pending">
                未対応
              </option>
              <option value="resolved">
                対応済み
              </option>
            </select>
          </label>

          <p className={styles.muted}>
            保存した回答は、送信した利用者の画面に表示されます。
          </p>

          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}

          <button
            type="button"
            className={styles.button}
            disabled={saving}
            onClick={save}
          >
            {saving
              ? "保存中…"
              : "回答・対応状況を保存"}
          </button>
        </div>
      </details>

      {item.reply && (
        <div className={styles.reply}>
          <strong>保存済みの回答</strong>
          <p className={styles.text}>
            {item.reply}
          </p>
        </div>
      )}
    </article>
  );
}

export default function InquiriesPage() {
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(0);
  const [version, setVersion] = useState(0);

  const [data, setData] = useState<InquiryList>({
    items: [],
    total: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError("");

    supportRequest<InquiryList>(
      `/api/super-admin/inquiries?status=${status}&page=${page}`
    )
      .then((result) => {
        if (active) setData(result);
      })
      .catch((error) => {
        if (!active) return;

        setError(
          error instanceof Error
            ? error.message
            : "取得できませんでした。"
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [status, page, version]);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>お問い合わせ管理</h1>
        <p>
          各社から届いた問い合わせを確認し、
          回答・対応状況を管理します。
        </p>
      </header>

      <div className={styles.row}>
        <label>
          表示する問い合わせ
          <select
            className={styles.input}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(0);
              setNotice("");
            }}
          >
            <option value="pending">
              未対応
            </option>
            <option value="resolved">
              対応済み
            </option>
            <option value="all">
              すべて
            </option>
          </select>
        </label>

        <button
          type="button"
          className={`${styles.button} ${styles.secondary}`}
          disabled={loading}
          onClick={() =>
            setVersion((value) => value + 1)
          }
        >
          再読み込み
        </button>
      </div>

      <p
        role="status"
        className={
          notice ? styles.success : undefined
        }
      >
        {notice}
      </p>

      {loading ? (
        <p role="status">読み込み中…</p>
      ) : error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : (
        <>
          <p className={styles.muted}>
            {data.total}件
          </p>

          {data.items.length === 0 && (
            <p className={styles.card}>
              該当するお問い合わせはありません。
            </p>
          )}

          {data.items.map((item) => (
            <InquiryCard
              key={`${item.id}:${item.updated_at}`}
              item={item}
              onSaved={() => {
                setNotice("保存しました。");
                setVersion((value) => value + 1);
              }}
            />
          ))}
        </>
      )}

      <div className={styles.row}>
        <button
          type="button"
          className={`${styles.button} ${styles.secondary}`}
          disabled={loading || page === 0}
          onClick={() =>
            setPage((value) => value - 1)
          }
        >
          前へ
        </button>

        <span>{page + 1}ページ</span>

        <button
          type="button"
          className={`${styles.button} ${styles.secondary}`}
          disabled={
            loading ||
            Boolean(error) ||
            (page + 1) * supportPageSize >= data.total
          }
          onClick={() =>
            setPage((value) => value + 1)
          }
        >
          次へ
        </button>
      </div>
    </div>
  );
}