import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { useMarketplaceAccess } from "@/hooks/useMarketplaceAccess";
import MarketplaceComingSoon from "@/components/marketplace/MarketplaceComingSoon";

const MarketplaceGate = ({ children }: { children: ReactNode }) => {
  const { canAccess, loading } = useMarketplaceAccess();

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <Loader2
          className="w-8 h-8 animate-spin text-primary"
          aria-label="Carregando marketplace"
        />
      </div>
    );
  }

  if (!canAccess) return <MarketplaceComingSoon />;
  return <>{children}</>;
};

export default MarketplaceGate;
