import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAdmin } from "@/hooks/useAdmin";
import { canAccessMarketplace, parseSettingFlag } from "@/lib/marketplaceAccess";

export function useMarketplaceAccess() {
  const { isAdmin, loading: adminLoading } = useAdmin();
  const [publicEnabled, setPublicEnabled] = useState(false);
  const [requireApproval, setRequireApproval] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(true);

  const refresh = useCallback(async () => {
    setSettingsLoading(true);
    try {
      const [{ data: publicFlag }, { data: approvalFlag }] = await Promise.all([
        supabase.rpc("marketplace_is_public"),
        supabase.rpc("marketplace_require_approval"),
      ]);
      setPublicEnabled(parseSettingFlag(publicFlag, false));
      setRequireApproval(parseSettingFlag(approvalFlag, false));
    } catch (error) {
      console.error("Error loading marketplace flags:", error);
      setPublicEnabled(false);
      setRequireApproval(false);
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const loading = adminLoading || settingsLoading;
  const canAccess = canAccessMarketplace({ isAdmin, publicEnabled });

  return {
    isAdmin,
    publicEnabled,
    requireApproval,
    canAccess,
    loading,
    refresh,
  };
}
