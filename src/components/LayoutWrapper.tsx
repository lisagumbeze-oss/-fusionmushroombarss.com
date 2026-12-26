'use client';

import { usePathname } from 'next/navigation';
import { LazyMotion, domAnimation, MotionConfig } from 'framer-motion';
import Header from "@/components/Header/Header";
import Footer from "@/components/Footer/Footer";
import MobileBottomNav from "@/components/MobileBottomNav/MobileBottomNav";
import ScrollProgress from "@/components/ScrollProgress";
import SocialProof from "@/components/SocialProof/SocialProof";

export default function LayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith('/admin');

  if (isAdmin) {
    return <>{children}</>;
  }

  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domAnimation}>
        <ScrollProgress />
        <Header />
        <main key={pathname} className="route-enter">{children}</main>
        <Footer />
        <MobileBottomNav />
        <SocialProof />
      </LazyMotion>
    </MotionConfig>
  );
}
