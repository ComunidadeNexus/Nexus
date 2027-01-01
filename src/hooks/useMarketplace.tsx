import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export type ListingCategory = string;
export type ListingCondition = "novo" | "usado" | "recondicionado";
export type ListingStatus =
  "pending" | "active" | "sold" | "paused" | "deleted" | "removed" | "expired";

export interface MarketplaceListing {
  id: string;
  user_id: string;
  title: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  subcategory: string | null;
  condition: string | null;
  images: string[];
  location: string | null;
  is_negotiable: boolean;
  status: string;
  views_count: number;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  renewed_at: string | null;
}

interface ListingFilters {
  category?: string;
  subcategory?: string;
  minPrice?: number;
  maxPrice?: number;
  search?: string;
  sortBy?: "recent" | "price_asc" | "price_desc" | "popular";
  favoritesOnly?: boolean;
}

interface SellerInfo {
  user_id: string;
  name: string | null;
  avatar_url: string | null;
  is_verified: boolean;
}

function formatListingRow(listing: Record<string, unknown>): MarketplaceListing {
  return {
    id: String(listing.id),
    user_id: String(listing.user_id),
    title: String(listing.title ?? ""),
    description: String(listing.description ?? ""),
    price: Number(listing.price ?? 0),
    currency: String(listing.currency ?? "BRL"),
    category: String(listing.category ?? ""),
    subcategory: (listing.subcategory as string | null) ?? null,
    condition: (listing.condition as string | null) ?? null,
    images: Array.isArray(listing.images)
      ? (listing.images as unknown[]).map((img) => String(img))
      : [],
    location: (listing.location as string | null) ?? null,
    is_negotiable: Boolean(listing.is_negotiable),
    status: String(listing.status ?? "active"),
    views_count: Number(listing.views_count ?? 0),
    approved_at: (listing.approved_at as string | null) ?? null,
    created_at: String(listing.created_at ?? ""),
    updated_at: String(listing.updated_at ?? ""),
    renewed_at: (listing.renewed_at as string | null) ?? null,
  };
}

async function fetchSellers(userIds: string[]) {
  const sellersMap: Record<string, SellerInfo> = {};
  if (userIds.length === 0) return sellersMap;
  const { data: profilesData } = await supabase
    .from("profiles")
    .select("user_id, name, avatar_url, is_verified")
    .in("user_id", userIds);

  (profilesData || []).forEach((profile) => {
    sellersMap[profile.user_id] = {
      user_id: profile.user_id,
      name: profile.name,
      avatar_url: profile.avatar_url,
      is_verified: profile.is_verified,
    };
  });
  return sellersMap;
}

export const useMarketplace = (filters?: ListingFilters) => {
  const { user } = useAuth();
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [sellers, setSellers] = useState<Record<string, SellerInfo>>({});
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchListings = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      let query = supabase.from("marketplace_listings").select("*").eq("status", "active");

      if (filters?.category) {
        query = query.eq("category", filters.category);
      }

      if (filters?.subcategory) {
        query = query.eq("subcategory", filters.subcategory);
      }

      if (filters?.minPrice !== undefined) {
        query = query.gte("price", filters.minPrice);
      }

      if (filters?.maxPrice !== undefined) {
        query = query.lte("price", filters.maxPrice);
      }

      if (filters?.search) {
        const term = filters.search.replace(/[%_,]/g, " ").trim();
        if (term) {
          query = query.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
        }
      }

      switch (filters?.sortBy) {
        case "price_asc":
          query = query.order("price", { ascending: true });
          break;
        case "price_desc":
          query = query.order("price", { ascending: false });
          break;
        case "popular":
          query = query.order("views_count", { ascending: false });
          break;
        default:
          query = query.order("created_at", { ascending: false });
      }

      const { data, error: queryError } = await query;
      if (queryError) throw queryError;

      let formattedListings = (data || []).map((listing) =>
        formatListingRow(listing as unknown as Record<string, unknown>),
      );

      let favoriteIds = new Set<string>();
      if (user) {
        const { data: favoritesData } = await supabase
          .from("marketplace_favorites")
          .select("listing_id")
          .eq("user_id", user.id);
        favoriteIds = new Set((favoritesData || []).map((favorite) => favorite.listing_id));
        setFavorites(favoriteIds);
      } else {
        setFavorites(new Set());
      }

      if (filters?.favoritesOnly) {
        formattedListings = formattedListings.filter((listing) => favoriteIds.has(listing.id));
      }

      setListings(formattedListings);
      setSellers(
        await fetchSellers([...new Set(formattedListings.map((listing) => listing.user_id))]),
      );
    } catch (err) {
      console.error("Error fetching listings:", err);
      setError("Não foi possível carregar os anúncios. Tente de novo.");
      setListings([]);
    } finally {
      setIsLoading(false);
    }
  }, [
    user,
    filters?.category,
    filters?.subcategory,
    filters?.minPrice,
    filters?.maxPrice,
    filters?.search,
    filters?.sortBy,
    filters?.favoritesOnly,
  ]);

  const createListing = async (
    listing: Omit<
      MarketplaceListing,
      "id" | "user_id" | "views_count" | "created_at" | "updated_at"
    >,
  ) => {
    if (!user) return { error: "Not authenticated", data: null };

    try {
      const { data, error: insertError } = await supabase
        .from("marketplace_listings")
        .insert({
          ...listing,
          user_id: user.id,
          images: listing.images || [],
        })
        .select()
        .single();

      if (insertError) throw insertError;

      await fetchListings();
      return { data, error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao criar anúncio";
      console.error("Error creating listing:", err);
      return { error: message, data: null };
    }
  };

  const updateListing = async (id: string, updates: Partial<MarketplaceListing>) => {
    if (!user) return { error: "Not authenticated" };

    try {
      const { error: updateError } = await supabase
        .from("marketplace_listings")
        .update(updates)
        .eq("id", id)
        .eq("user_id", user.id);

      if (updateError) throw updateError;

      await fetchListings();
      return { error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao atualizar anúncio";
      console.error("Error updating listing:", err);
      return { error: message };
    }
  };

  const deleteListing = async (id: string) => {
    if (!user) return { error: "Not authenticated" };

    setListings((prev) => prev.filter((listing) => listing.id !== id));

    try {
      const { error: deleteError } = await supabase
        .from("marketplace_listings")
        .update({ status: "deleted" as ListingStatus })
        .eq("id", id)
        .eq("user_id", user.id);

      if (deleteError) throw deleteError;

      await fetchListings();
      return { error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao excluir anúncio";
      console.error("Error deleting listing:", err);
      return { error: message };
    }
  };

  const toggleFavorite = async (listingId: string) => {
    if (!user) return { error: "Not authenticated" };

    try {
      if (favorites.has(listingId)) {
        const { error: deleteError } = await supabase
          .from("marketplace_favorites")
          .delete()
          .eq("user_id", user.id)
          .eq("listing_id", listingId);
        if (deleteError) throw deleteError;

        setFavorites((prev) => {
          const next = new Set(prev);
          next.delete(listingId);
          return next;
        });
      } else {
        const { error: insertError } = await supabase
          .from("marketplace_favorites")
          .insert({ user_id: user.id, listing_id: listingId });
        if (insertError) throw insertError;

        setFavorites((prev) => new Set([...prev, listingId]));
      }

      return { error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao favoritar";
      console.error("Error toggling favorite:", err);
      return { error: message };
    }
  };

  const incrementViews = async (listingId: string) => {
    try {
      const { data, error: rpcError } = await supabase.rpc("increment_marketplace_listing_view", {
        p_listing_id: listingId,
      });
      if (rpcError) throw rpcError;
      if (typeof data === "number") {
        setListings((prev) =>
          prev.map((listing) =>
            listing.id === listingId ? { ...listing, views_count: data } : listing,
          ),
        );
      }
    } catch (err) {
      console.error("Error incrementing views:", err);
    }
  };

  useEffect(() => {
    void fetchListings();
  }, [fetchListings]);

  return {
    listings,
    sellers,
    favorites,
    isLoading,
    error,
    createListing,
    updateListing,
    deleteListing,
    toggleFavorite,
    incrementViews,
    refetch: fetchListings,
  };
};

export const useMarketplaceListing = (listingId?: string) => {
  const { user } = useAuth();
  const [listing, setListing] = useState<MarketplaceListing | null>(null);
  const [seller, setSeller] = useState<SellerInfo | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchListing = useCallback(async () => {
    if (!listingId) {
      setListing(null);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const { data, error: queryError } = await supabase
        .from("marketplace_listings")
        .select("*")
        .eq("id", listingId)
        .maybeSingle();
      if (queryError) throw queryError;
      if (!data) {
        setListing(null);
        setSeller(null);
        return;
      }

      const formatted = formatListingRow(data as unknown as Record<string, unknown>);
      setListing(formatted);
      const sellersMap = await fetchSellers([formatted.user_id]);
      setSeller(sellersMap[formatted.user_id] || null);

      if (user) {
        const { data: favorite } = await supabase
          .from("marketplace_favorites")
          .select("id")
          .eq("user_id", user.id)
          .eq("listing_id", listingId)
          .maybeSingle();
        setIsFavorite(Boolean(favorite));
      } else {
        setIsFavorite(false);
      }
    } catch (err) {
      console.error("Error fetching listing:", err);
      setError("Não foi possível abrir este anúncio.");
      setListing(null);
    } finally {
      setIsLoading(false);
    }
  }, [listingId, user]);

  useEffect(() => {
    void fetchListing();
  }, [fetchListing]);

  const toggleFavorite = async () => {
    if (!user || !listingId) return { error: "Not authenticated" };
    try {
      if (isFavorite) {
        const { error: deleteError } = await supabase
          .from("marketplace_favorites")
          .delete()
          .eq("user_id", user.id)
          .eq("listing_id", listingId);
        if (deleteError) throw deleteError;
        setIsFavorite(false);
      } else {
        const { error: insertError } = await supabase
          .from("marketplace_favorites")
          .insert({ user_id: user.id, listing_id: listingId });
        if (insertError) throw insertError;
        setIsFavorite(true);
      }
      return { error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao favoritar";
      return { error: message };
    }
  };

  const incrementViews = async () => {
    if (!listingId) return;
    try {
      const { data, error: rpcError } = await supabase.rpc("increment_marketplace_listing_view", {
        p_listing_id: listingId,
      });
      if (rpcError) throw rpcError;
      if (typeof data === "number") {
        setListing((prev) => (prev ? { ...prev, views_count: data } : prev));
      }
    } catch (err) {
      console.error("Error incrementing views:", err);
    }
  };

  return {
    listing,
    seller,
    isFavorite,
    isLoading,
    error,
    toggleFavorite,
    incrementViews,
    refetch: fetchListing,
  };
};

export const useMyListings = () => {
  const { user } = useAuth();
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMyListings = useCallback(async () => {
    if (!user) {
      setListings([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      const { data, error: queryError } = await supabase
        .from("marketplace_listings")
        .select("*")
        .eq("user_id", user.id)
        .neq("status", "deleted")
        .neq("status", "removed")
        .order("created_at", { ascending: false });

      if (queryError) throw queryError;

      setListings(
        (data || []).map((listing) =>
          formatListingRow(listing as unknown as Record<string, unknown>),
        ),
      );
    } catch (err) {
      console.error("Error fetching my listings:", err);
      setError("Não foi possível carregar seus anúncios.");
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  const updateStatus = async (id: string, status: ListingStatus) => {
    if (!user) return { error: "Not authenticated" };
    try {
      const { error: updateError } = await supabase
        .from("marketplace_listings")
        .update({ status })
        .eq("id", id)
        .eq("user_id", user.id);
      if (updateError) throw updateError;
      await fetchMyListings();
      return { error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao atualizar anúncio";
      return { error: message };
    }
  };

  const deleteListing = async (id: string) => updateStatus(id, "deleted");

  const renewListing = async (id: string) => {
    if (!user) return { error: "Not authenticated" };
    try {
      const { error: rpcError } = await supabase.rpc("renew_marketplace_listing", {
        p_listing_id: id,
      });
      if (rpcError) throw rpcError;
      await fetchMyListings();
      return { error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao renovar anúncio";
      return { error: message };
    }
  };

  useEffect(() => {
    void fetchMyListings();
  }, [fetchMyListings]);

  return {
    listings,
    isLoading,
    error,
    refetch: fetchMyListings,
    updateStatus,
    deleteListing,
    renewListing,
  };
};
