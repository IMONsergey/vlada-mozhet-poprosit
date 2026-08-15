import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Влада может попросить",
  description: "Поручения из Telegram в одном понятном списке.",
  other: {
    "codex-preview": "development",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
