import "./globals.css";
import Nav from "@/components/Nav";

export const metadata = {
  title: "Trend IQ",
  description: "加密永续行情与模拟盘 · 不构成投资建议",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="bg-bg text-txt antialiased">
        <Nav />
        <main className="md:pl-52 pb-16 md:pb-0 min-h-screen">
          {children}
        </main>
      </body>
    </html>
  );
}
