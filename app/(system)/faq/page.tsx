import Link from "next/link";
import styles from "@/app/components/Support.module.css";

const faqs = [
  {
    q: "日報はどこから登録できますか？",
    a: "左メニューの「日報」を開き、「日報を新規登録」から入力できます。登録後は日報一覧で内容を確認してください。",
  },
  {
    q: "日報に施工写真を付けられますか？",
    a: "はい。日報の登録画面で施工写真を複数枚追加できます。写真を選んだあと、日報を保存してください。",
  },
  {
    q: "自分が入る現場はどこで確認できますか？",
    a: "画面上部のカレンダーボタンを押すと、自分の番割カレンダーが開きます。日付ごとの現場名や昼・夜の予定を確認できます。",
  },
  {
    q: "ホームの稼働・残業・運転・OPの内訳は見られますか？",
    a: "それぞれのカードをタップすると内訳が開きます。確認済みの日報をもとに集計されるため、未確認の日報は集計に含まれません。",
  },
  {
    q: "番割はどのように配置しますか？",
    a: "管理者は番割作成画面でスタッフをドラッグして人員配置できます。配置した予定はスタッフのカレンダーからも確認できます。",
  },
  {
    q: "表示内容が古い・画面がうまく動かない場合は？",
    a: "通信状態を確認し、入力中の内容があれば保存してから画面を再読み込みしてください。解決しない場合は、発生した画面名・操作・エラー内容をお問い合わせからお知らせください。",
  },
  {
    q: "問い合わせの回答はどこで確認できますか？",
    a: "「お問い合わせ」画面の「自分のお問い合わせ」から確認できます。回答はDS内に表示されます。メールでの通知はありません。",
  },
];

export default function FaqPage() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>よくある質問</h1>
        <p>
          DSの基本的な使い方をまとめました。
          質問をタップすると回答が開きます。
        </p>
      </header>

      <section
        className={styles.card}
        aria-label="質問と回答"
      >
        {faqs.map(({ q, a }) => (
          <details className={styles.faq} key={q}>
            <summary>{q}</summary>
            <p className={styles.text}>{a}</p>
          </details>
        ))}
      </section>

      <section className={styles.card}>
        <h2>解決しない場合はこちら</h2>

        <p className={styles.muted}>
          操作方法・不具合・機能の要望について、
          運営にご相談いただけます。
        </p>

        <Link
          className={styles.link}
          href="/contact"
        >
          お問い合わせを開く →
        </Link>
      </section>
    </div>
  );
}