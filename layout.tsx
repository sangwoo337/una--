import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'UNA 작업심의 취합 허브',
  description: '정기 엑셀(.xlsm/.xlsx) 업로드·자동 취합·최신본 관리 및 대시보드',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
