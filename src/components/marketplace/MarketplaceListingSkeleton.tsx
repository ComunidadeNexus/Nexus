import { Skeleton } from "@/components/ui/skeleton";

export const MarketplaceListingSkeleton = () => (
  <div className="overflow-hidden rounded-2xl border border-border bg-card">
    <Skeleton className="aspect-[4/3] w-full rounded-none" />
    <div className="space-y-2 p-3">
      <Skeleton className="h-5 w-20 rounded-full" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
      <div className="flex items-center gap-2 pt-1">
        <Skeleton className="h-6 w-6 rounded-full" />
        <Skeleton className="h-3 w-24" />
      </div>
    </div>
  </div>
);

export const MarketplaceGridSkeleton = ({ count = 8 }: { count?: number }) => (
  <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-3">
    {Array.from({ length: count }).map((_, index) => (
      <MarketplaceListingSkeleton key={index} />
    ))}
  </div>
);

export const MarketplaceDetailSkeleton = () => (
  <div className="space-y-4">
    <Skeleton className="h-8 w-24" />
    <Skeleton className="aspect-[16/10] w-full rounded-2xl" />
    <div className="flex gap-2">
      <Skeleton className="h-16 w-16 rounded-xl" />
      <Skeleton className="h-16 w-16 rounded-xl" />
      <Skeleton className="h-16 w-16 rounded-xl" />
    </div>
    <Skeleton className="h-8 w-2/3" />
    <Skeleton className="h-7 w-32" />
    <Skeleton className="h-24 w-full" />
  </div>
);
