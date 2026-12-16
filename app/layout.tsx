import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "名工大院 履修チェッカー",
  description: "名古屋工業大学大学院 工学研究科博士前期課程向けの非公式ツールです。時間割のマスから講義を選ぶと、修了に必要な残りの単位がわかります。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ja"><body>{children}</body></html>;
}
