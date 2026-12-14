"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  supportCategories,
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

export default function ContactPage() {
  const [category, setCategory] = useState<string>(
    supportCategories[0]
  );
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [success, setSuccess] = useState("");

  const [data, setData] = useState<InquiryList>({
    items: [],
    total: 0,
  });
  const [page, setPage] = useState(0);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const sendingRef = useRef(false);

  const reload = useCallback(() => {
    setVersion((value) => value + 1);
  }, []);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setLoadError("");

    supportRequest<InquiryList>(
      `/api/support/inquiries?page=${page}`
    )
      .then((result) => {
        if (active) setData(result);
      })
      .catch((error) => {
        if (!active) return;

        setLoadError(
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
  }, [page, version]);

  async function submit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (sendingRef.current) return;

    sendingRef.current = true;
    setSending(true);
    setSendError("");
    setSuccess("");

    try {
      await supportRequest("/api/support/inquiries", {
        method: "POST",
        body: JSON.stringify({
          category,
          subject,
          message,
        }),
      });

      setSubject("");
      setMessage("");
      setSuccess(
        "お問い合わせを送信しました。回答は下の履歴から確認できます。"
      );

      setPage(0);
      reload();
    } catch (error) {
      setSendError(
        error instanceof Error
          ? error.message
          : "送信できませんでした。"
      );
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>お問い合わせ</h1>
        <p>
          操作方法・不具合・機能の要望について、
          運営にご相談ください。
        </p>

        <Link href="/faq" className={styles.link}>
          送信前によくある質問を確認する →
        </Link>
      </header>

      <section className={styles.card}>
        <h2>新しいお問い合わせ</h2>

        <p className={styles.muted}>
          会社名とお名前はログイン情報から送信されます。
          パスワードは入力しないでください。
        </p>

        <form onSubmit={submit}>
          <label className={styles.field}>
            種類
            <select
              className={styles.input}
              value={category}
              disabled={sending}
              onChange={(event) =>
                setCategory(event.target.value)
              }
            >
              {supportCategories.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            件名（必須・100文字以内）
            <input
              className={styles.input}
              required
              maxLength={100}
              value={subject}
              disabled={sending}
              onChange={(event) =>
                setSubject(event.target.value)
              }
            />
          </label>

          <label className={styles.field}>
            内容（必須・5,000文字以内）
            <textarea
              className={styles.input}
              required
              maxLength={5000}
              value={message}
              disabled={sending}
              onChange={(event) =>
                setMessage(event.target.value)
              }
              placeholder="画面名や操作手順などをお知らせください。"
            />
          </label>

          {sendError && (
            <p className={styles.error} role="alert">
              {sendError}
            </p>
          )}

          <p
            role="status"
            className={
              success ? styles.success : undefined
            }
          >
            {success}
          </p>

          <button
            type="submit"
            className={styles.button}
            disabled={
              sending ||
              !subject.trim() ||
              !message.trim()
            }
          >
            {sending
              ? "送信中…"
              : "お問い合わせを送信"}
          </button>
        </form>
      </section>

      <section aria-labelledby="history-heading">
        <div className={styles.row}>
          <h2 id="history-heading">
            自分のお問い合わせ
          </h2>

          <button
            type="button"
            className={`${styles.button} ${styles.secondary}`}
            disabled={loading}
            onClick={reload}
          >
            再読み込み
          </button>
        </div>

        <p className={styles.muted}>
          回答はこの画面で確認できます。
          メールでの通知はありません。
        </p>

        {loading ? (
          <p role="status">読み込み中…</p>
        ) : loadError ? (
          <p className={styles.error} role="alert">
            {loadError}
          </p>
        ) : (
          <>
            {data.items.length === 0 && (
              <p className={styles.card}>
                お問い合わせはありません。
              </p>
            )}

            {data.items.map((item) => (
              <article
                className={styles.card}
                key={item.id}
              >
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

                <p className={styles.muted}>
                  {item.category}
                </p>

                <h3 className={styles.text}>
                  {item.subject}
                </h3>

                <p className={styles.text}>
                  {item.message}
                </p>

                {item.reply && (
                  <div className={styles.reply}>
                    <strong>運営からの回答</strong>
                    <p className={styles.text}>
                      {item.reply}
                    </p>
                  </div>
                )}
              </article>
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
              Boolean(loadError) ||
              (page + 1) * supportPageSize >= data.total
            }
            onClick={() =>
              setPage((value) => value + 1)
            }
          >
            次へ
          </button>
        </div>
      </section>
    </div>
  );
}