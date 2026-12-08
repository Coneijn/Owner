'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import LanguageSwitch from './LanguageSwitch';
import MapFloatingButtons from '@/app/map/ui/MapFloatingButtons';

const HEADER_TEXTS = {
  es: { home: "Inicio", properties: "Propiedades", sellers: "Listar Mi Casa", about: "Nosotros", blog: "Blog", caseStudies: "Casos de Estudio", contact: "Contacto", login: "Login" },
  en: { home: "Home", properties: "Properties", sellers: "List My Home", about: "About Us", blog: "Blog", caseStudies: "Case Studies", contact: "Contact", login: "Login" }
};

interface HeaderProps {
  lang: 'es' | 'en';
  /** Language written into links to the rest of the site. Defaults to the visible language. */
  linkLang?: 'es' | 'en';
  activePage?: string;
}

export default function Header({ lang, linkLang, activePage }: HeaderProps) {
  const t = HEADER_TEXTS[lang];
  const hrefLang = linkLang ?? lang;
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const getLinkClass = (page: string) => {
    return activePage === page 
      ? "text-[#f8ed1a] cursor-default font-black" 
      : "text-gray-300 hover:text-white transition font-medium";
  };

  return (
    <>
    <header className="bg-[#1a1a1a] shadow-lg sticky top-0 z-[60] border-b border-gray-800 h-16 md:h-20">
        <div className="max-w-8xl mx-auto px-4 h-full relative flex justify-between items-center">
        <Link href={`/?lang=${hrefLang}`} className="flex items-center gap-2 z-50">
  <div className="relative w-8 h-8 md:w-10 md:h-10 rounded-full overflow-hidden border-2 border-[#f8ed1a] bg-[#f8ed1a]">
    <Image src="/logo.png" alt="Logo" fill className="object-cover" />
  </div>
  <span className="text-sm md:text-xl font-black uppercase text-white tracking-tighter">
    DUEÑO A <span className="text-[#f8ed1a]">DUEÑO</span>
  </span>
</Link>
            <div className="flex items-center gap-4">
                <nav className="hidden lg:flex gap-6 text-sm">
                    <Link href={`/?lang=${hrefLang}`} className={getLinkClass('home')}>{t.home}</Link>
                    <Link href={`/properties?lang=${hrefLang}`} className={getLinkClass('properties')}>{t.properties}</Link>
                    <Link href={`/sellers?lang=${hrefLang}`} className={getLinkClass('sellers')}>{t.sellers}</Link>
                    <Link href={`/about-us?lang=${hrefLang}`} className={getLinkClass('about')}>{t.about}</Link>
                    <Link href={`https://blog.ownertodueno.com/`} className={getLinkClass('blog')}>{t.blog}</Link> 
                    <Link href={`/case-studies?lang=${hrefLang}`} className={getLinkClass('case-studies')}>{t.caseStudies}</Link>
                    <Link href={`/contact-us?lang=${hrefLang}`} className={getLinkClass('contact')}>{t.contact}</Link>
                </nav>

                <Link href="/login" className="hidden lg:block bg-[#f8ed1a] text-[#1a1a1a] hover:bg-yellow-300 px-4 py-2 rounded-md font-bold text-sm uppercase">
                  {t.login}
                </Link>

                <div className="lg:hidden scale-90 origin-right">
                    <LanguageSwitch lang={lang} />
                </div>

                <button 
                    onClick={() => setIsMobileMenuOpen(true)}
                    className="lg:hidden text-white p-2 focus:outline-none"
                >
                    <span className="text-2xl">☰</span>
                </button>
            </div>

            <div className="hidden lg:block absolute top-1/2 translate-y-14 right-4">
                 <div className="scale-90"><LanguageSwitch lang={lang} /></div>
            </div>
        </div>
      </header>

      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-[70] bg-black/90 backdrop-blur-xl flex flex-col justify-center items-center gap-8 transition-all">
            <button 
                onClick={() => setIsMobileMenuOpen(false)}
                className="absolute top-6 right-6 text-white text-4xl"
            >
                &times;
            </button>
            
      {activePage !== 'operators' && <MapFloatingButtons lang={lang} />}
            <nav className="flex flex-col items-center gap-6 text-xl">
                <Link href={`/?lang=${hrefLang}`} onClick={() => setIsMobileMenuOpen(false)} className={getLinkClass('home')}>{t.home}</Link>
                <Link href={`/properties?lang=${hrefLang}`} onClick={() => setIsMobileMenuOpen(false)} className={getLinkClass('properties')}>{t.properties}</Link>
                <Link href={`/sellers?lang=${hrefLang}`} onClick={() => setIsMobileMenuOpen(false)} className={getLinkClass('sellers')}>{t.sellers}</Link>
                <Link href={`/about-us?lang=${hrefLang}`} onClick={() => setIsMobileMenuOpen(false)} className={getLinkClass('about')}>{t.about}</Link>
                <Link href={`/blog?lang=${hrefLang}`} onClick={() => setIsMobileMenuOpen(false)} className={getLinkClass('blog')}>{t.blog}</Link>
                <Link href={`/case-studies?lang=${hrefLang}`} onClick={() => setIsMobileMenuOpen(false)} className={getLinkClass('case-studies')}>{t.caseStudies}</Link>
                <Link href={`/contact-us?lang=${hrefLang}`} onClick={() => setIsMobileMenuOpen(false)} className={getLinkClass('contact')}>{t.contact}</Link>
            </nav>

            <Link href="/login" onClick={() => setIsMobileMenuOpen(false)} className="bg-[#f8ed1a] text-black px-8 py-3 rounded-full font-black text-lg uppercase shadow-[0_0_20px_rgba(248,237,26,0.4)]">
                {t.login}
            </Link>
        </div>
      )}
    </>
  );
}