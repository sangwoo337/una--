import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'UNA 작업심의 취합 허브',
  description: '회원가입 없이 바로 쓰는 정기 엑셀(.xlsm/.xlsx) 업로드·자동 취합·대시보드',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
