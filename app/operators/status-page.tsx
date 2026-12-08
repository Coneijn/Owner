import Image from 'next/image';
import Header from '@/app/components/Header';
import type { Lang } from './copy';

export default function OperatorStatusPage({
  lang,
  linkLang,
  title,
  body,
  children,
}: {
  lang: Lang;
  linkLang: Lang;
  title: string;
  body: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#0a0f1c] text-white font-sans antialiased">
      <Header lang={lang} linkLang={linkLang} activePage="operators" />
      <main className="relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(rgba(248,237,26,0.08)_1px,transparent_1px)] [background-size:22px_22px]" />
        <div className="relative max-w-xl mx-auto px-4 py-20 md:py-28 text-center">
          <Image src="/operators/frog-apply.png" alt="" width={160} height={160} className="mx-auto w-32 h-32" />
          <h1 className="mt-6 text-4xl md:text-5xl font-black uppercase tracking-tighter text-[#f8ed1a]">{title}</h1>
          <p className="mt-4 text-lg text-gray-300">{body}</p>
          {children && <div className="mt-8 flex flex-col items-center gap-3">{children}</div>}
        </div>
      </main>
    </div>
  );
}
