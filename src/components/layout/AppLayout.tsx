import React from "react";
import { Outlet, useLocation } from "react-router-dom";
import FeedLayout from "@/components/feed/FeedLayout";
import { FloatingHelpButtons } from "./FloatingHelpButtons";
import { PwaInstallBanner } from "@/components/PwaInstallBanner";
import { OnboardingModal } from "@/components/engagement/OnboardingModal";

const HIDE_FAB_PREFIXES = ["/chat", "/mensagens", "/ao-vivo", "/marketplace"];

const AppLayout = () => {
  const location = useLocation();
  const isMarketplace = location.pathname.startsWith("/marketplace");
  const hideRightSidebar =
    location.pathname !== "/feed" &&
    location.pathname !== "/comunidade" &&
    location.pathname !== "/popular";

  const flushMobile =
    isMarketplace ||
    location.pathname === "/feed" ||
    location.pathname === "/comunidade" ||
    location.pathname === "/popular" ||
    location.pathname.startsWith("/nucleo/") ||
    location.pathname.startsWith("/post/");

  const hideFabs = HIDE_FAB_PREFIXES.some(
    (prefix) => location.pathname === prefix || location.pathname.startsWith(`${prefix}/`),
  );

  return (
    <>
      <FeedLayout hideRightSidebar={hideRightSidebar} flushMobile={flushMobile}>
        <Outlet />
      </FeedLayout>
      {!hideFabs && <FloatingHelpButtons />}
      <PwaInstallBanner />
      <OnboardingModal />
    </>
  );
};

export default AppLayout;
