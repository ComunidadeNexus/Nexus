import { Star } from "lucide-react";
import { formatReputationLabel, type SellerReputation } from "@/lib/marketplaceReputation";
import { cn } from "@/lib/utils";

const SellerReputationBadge = ({
  reputation,
  className,
}: {
  reputation?: SellerReputation | null;
  className?: string;
}) => {
  const filled = Math.round(reputation?.avgRating || 0);
  return (
    <span
      className={cn("inline-flex items-center gap-1 text-[11px] text-muted-foreground", className)}
    >
      <Star
        className={cn(
          "h-3.5 w-3.5",
          reputation && reputation.reviewCount > 0
            ? "fill-amber-400 text-amber-400"
            : "text-muted-foreground",
        )}
      />
      {formatReputationLabel(reputation)}
      {filled > 0 ? <span className="sr-only">{filled} de 5 estrelas</span> : null}
    </span>
  );
};

export default SellerReputationBadge;
