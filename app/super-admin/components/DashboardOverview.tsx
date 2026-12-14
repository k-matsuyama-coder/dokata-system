"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type {
  DashboardContract,
  SuperAdminDashboard,
} from "@/lib/superAdminDashboard";
import { supportRequest } from "@/lib/supportClient";
import { supportDate } from "@/lib/support";
import styles from "./DashboardOverview.module.css";

function ContractItem({
  contract,
}: {
  contract: DashboardContract;
}) {
  const expired = contract.remaining_days < 0;

  const remainingLabel = expired
    ? `${Math.abs(contract.remaining_days)}日超過`
    : contract.remaining_days === 0
      ? "本日期限"
      : `残り${contract.remaining_days}日`;

  return (
    <Link
      href={`/super-admin/organizations/${contract.id}`}
      className={styles.listItem}
    >
      <span
        className={`${styles.badge} ${
          expired
            ? styles.dangerBadge
            : styles.warningBadge
        }`}
      >
        {remainingLabel}
      </span>

      <h3 className={styles.itemTitle}>
        {contract.name}
      </h3>

      <p className={styles.meta}>
        {contract.status === "trial"
          ? "トライアル"
          : "利用中"}
        {" ／ 契約期限："}
        {contract.contract_end_date.replaceAll("-", "/")}
      </p>

      <span className={styles.link}>
        会社・契約情報を確認 →
      </span>
    </Link>
  );
}

export default function DashboardOverview() {
  const [data, setData] =
    useState<SuperAdminDashboard | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    setLoading(true);
    setError("");

    supportRequest<SuperAdminDashboard>(
      "/api/super-admin/dashboard",
      { signal: controller.signal }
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
      controller.abort();
    };
  }, [version]);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>
            運営ダッシュボード
          </h1>

          <p className={styles.description}>
            問い合わせと契約の状況を確認できます。
          </p>

          {data && (
            <p className={styles.meta}>
              日本時間
              {" "}
              {data.today.replaceAll("-", "/")}
              {" "}
              時点の集計
            </p>
          )}
        </div>

        <button
          type="button"
          className={styles.button}
          disabled={loading}
          onClick={() =>
            setVersion((value) => value + 1)
          }
        >
          {loading ? "更新中…" : "再読み込み"}
        </button>
      </header>

      {error && (
        <p className={styles.error} role="alert">
          {error}
          {data && (
            <>
              <br />
              現在表示しているのは前回取得した情報です。
            </>
          )}
        </p>
      )}

      {loading && !data && (
        <p role="status">読み込み中…</p>
      )}

      {data && (
        <>
          <div className={styles.cards}>
            <Link
              href="/super-admin/organizations"
              className={styles.card}
            >
              <div className={styles.cardLabel}>
                利用中の会社
              </div>
              <div className={styles.cardValue}>
                {data.counts.active}社
              </div>
              <div className={styles.cardHint}>
                会社管理を開く →
              </div>
            </Link>

            <Link
              href="/super-admin/organizations"
              className={styles.card}
            >
              <div className={styles.cardLabel}>
                トライアル
              </div>
              <div className={styles.cardValue}>
                {data.counts.trial}社
              </div>
              <div className={styles.cardHint}>
                会社管理を開く →
              </div>
            </Link>

            <Link
              href="/super-admin/inquiries"
              className={`${styles.card} ${
                data.counts.pendingInquiries > 0
                  ? styles.attention
                  : ""
              }`}
            >
              <div className={styles.cardLabel}>
                未対応の問い合わせ
              </div>
              <div className={styles.cardValue}>
                {data.counts.pendingInquiries}件
              </div>
              <div className={styles.cardHint}>
                問い合わせ管理を開く →
              </div>
            </Link>

            <a
              href="#expiring-contracts"
              className={`${styles.card} ${
                data.counts.expiringContracts > 0
                  ? styles.attention
                  : ""
              }`}
            >
              <div className={styles.cardLabel}>
                期限が近い契約
              </div>
              <div className={styles.cardValue}>
                {data.counts.expiringContracts}社
              </div>
              <div className={styles.cardHint}>
                本日から30日以内・下の一覧へ →
              </div>
            </a>
          </div>

          {data.counts.expiredContracts > 0 && (
            <div className={styles.alert}>
              <strong>
                契約期限を過ぎた会社が
                {data.counts.expiredContracts}社あります
              </strong>

              <a
                href="#expired-contracts"
                className={styles.link}
              >
                対象の会社を確認 →
              </a>
            </div>
          )}

          <div className={styles.sections}>
            <section className={styles.section}>
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>
                  未対応の問い合わせ
                </h2>

                <Link
                  href="/super-admin/inquiries"
                  className={styles.link}
                >
                  すべて見る →
                </Link>
              </div>

              <p className={styles.meta}>
                古い問い合わせから最大5件表示
              </p>

              {data.pendingInquiries.length === 0 ? (
                <p className={styles.empty}>
                  未対応の問い合わせはありません。
                </p>
              ) : (
                <div className={styles.list}>
                  {data.pendingInquiries.map((item) => (
                    <Link
                      key={item.id}
                      href="/super-admin/inquiries"
                      className={styles.listItem}
                    >
                      <span className={styles.badge}>
                        {item.category}
                      </span>

                      <h3 className={styles.itemTitle}>
                        {item.subject}
                      </h3>

                      <p className={styles.meta}>
                        {item.organization_name}
                        {" ／ "}
                        {item.user_name}
                      </p>

                      <p className={styles.meta}>
                        {supportDate(item.created_at)}
                      </p>

                      <span className={styles.link}>
                        問い合わせ管理で確認 →
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section
              id="expiring-contracts"
              className={styles.section}
            >
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>
                  期限が近い契約
                </h2>

                <Link
                  href="/super-admin/contracts"
                  className={styles.link}
                >
                  契約管理 →
                </Link>
              </div>

              <p className={styles.meta}>
                利用中・トライアルの会社が対象です。
                本日から30日以内の契約を、
                期限の早い順に最大5件表示します。
              </p>

              {data.expiringContracts.length === 0 ? (
                <p className={styles.empty}>
                  30日以内に期限を迎える契約はありません。
                </p>
              ) : (
                <div className={styles.list}>
                  {data.expiringContracts.map((contract) => (
                    <ContractItem
                      key={contract.id}
                      contract={contract}
                    />
                  ))}
                </div>
              )}
            </section>

            {data.counts.expiredContracts > 0 && (
              <section
                id="expired-contracts"
                className={styles.section}
              >
                <div className={styles.sectionHeader}>
                  <h2 className={styles.sectionTitle}>
                    期限を過ぎた契約
                  </h2>

                  <Link
                    href="/super-admin/contracts"
                    className={styles.link}
                  >
                    契約管理 →
                  </Link>
                </div>

                <p className={styles.meta}>
                  利用中・トライアルの会社が対象です。
                  期限の古い順に最大5件表示します。
                </p>

                <div className={styles.list}>
                  {data.expiredContracts.map((contract) => (
                    <ContractItem
                      key={contract.id}
                      contract={contract}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        </>
      )}
    </div>
  );
}