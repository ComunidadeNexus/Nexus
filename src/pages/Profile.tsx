import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useProfile } from "@/hooks/useProfile";
import { useFollowers } from "@/hooks/useFollowers";
import ProfileMainHeader from "@/components/profile/ProfileMainHeader";
import ProfileSidebarWidget from "@/components/profile/ProfileSidebarWidget";
import ProfileActivity from "@/components/profile/ProfileActivity";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import EditProfileModal from "@/components/profile/EditProfileModal";
import FollowListDialog from "@/components/profile/FollowListDialog";

import { ProfileComments } from "@/components/profile/ProfileComments";
import { ProfileSaved } from "@/components/profile/ProfileSaved";
import SellerReputationBadge from "@/components/marketplace/SellerReputation";
import SellerReviewsPanel from "@/components/marketplace/SellerReviewsPanel";
import { useSellerReputations } from "@/hooks/useSellerReputations";
import { BadgeCheck } from "lucide-react";

const Profile = () => {
  const { userId } = useParams();
  const navigate = useNavigate();
  const { profile, badges, isLoading, isOwnProfile, levelProgress, updateProfile, refetch } =
    useProfile(userId);
  const { followersCount, followingCount } = useFollowers(profile?.user_id || userId);
  const { reputationFor } = useSellerReputations(profile?.user_id ? [profile.user_id] : []);

  const [activeTab, setActiveTab] = useState("posts");
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [followListOpen, setFollowListOpen] = useState(false);
  const [followListTab, setFollowListTab] = useState<"followers" | "following">("followers");

  const openFollowList = (tab: "followers" | "following") => {
    setFollowListTab(tab);
    setFollowListOpen(true);
  };

  if (isLoading) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="w-full flex flex-col items-center justify-center py-20">
        <h1 className="text-2xl font-bold mb-4">Perfil não encontrado</h1>
        <Button onClick={() => navigate("/comunidade")}>Voltar para a Comunidade</Button>
      </div>
    );
  }

  return (
    <div className="w-full flex gap-6">
      <div className="flex-1 w-full min-w-0 max-w-[640px]">
        <ProfileMainHeader
          profile={profile}
          isOwnProfile={isOwnProfile}
          onEditClick={() => setIsEditModalOpen(true)}
          followersCount={followersCount}
          followingCount={followingCount}
          onOpenFollowList={openFollowList}
        />

        <div className="mb-4 rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center gap-2">
            {profile.is_verified ? (
              <span className="inline-flex items-center gap-1 text-sm font-medium text-sky-500">
                <BadgeCheck className="h-4 w-4" />
                Vendedor verificado
              </span>
            ) : null}
            <SellerReputationBadge
              reputation={reputationFor(profile.user_id)}
              className="text-sm"
            />
          </div>
          <SellerReviewsPanel sellerId={profile.user_id} />
        </div>

        <div className="mt-4">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar mb-4 px-1">
            {(
              [
                { id: "posts", label: "Posts" },
                { id: "comentarios", label: "Comentários" },
                ...(isOwnProfile ? [{ id: "salvo", label: "Salvos" }] : []),
                { id: "visao_geral", label: "Sobre" },
              ] as { id: string; label: string }[]
            ).map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`shrink-0 min-h-11 px-3.5 rounded-full text-xs font-semibold border transition-colors ${
                  activeTab === id
                    ? "bg-primary/15 text-primary border-primary/30"
                    : "bg-gray-100 dark:bg-[#2A3B42] text-gray-700 dark:text-gray-300 border-transparent"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {activeTab === "posts" && <ProfileActivity userId={profile.user_id} />}
          {activeTab === "comentarios" && <ProfileComments userId={profile.user_id} />}
          {activeTab === "salvo" && isOwnProfile && <ProfileSaved userId={profile.user_id} />}
          {activeTab === "visao_geral" && (
            <div className="p-8 bg-white dark:bg-[#1A282D] rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
              <h2 className="text-lg font-bold mb-4 gradient-text">
                Sobre {profile.name || profile.username}
              </h2>
              <p className="text-gray-700 dark:text-gray-300">
                {profile.bio || "Nenhuma biografia disponível."}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="hidden lg:block w-[310px] shrink-0">
        <ProfileSidebarWidget
          profile={profile}
          levelProgress={levelProgress}
          badges={badges}
          isOwnProfile={isOwnProfile}
          onEditClick={() => setIsEditModalOpen(true)}
          followersCount={followersCount}
          followingCount={followingCount}
          onOpenFollowList={openFollowList}
        />
      </div>

      {isOwnProfile && (
        <EditProfileModal
          profile={profile}
          open={isEditModalOpen}
          onOpenChange={setIsEditModalOpen}
          onUpdate={updateProfile}
          onRefetch={() => {
            void refetch();
          }}
        />
      )}

      <FollowListDialog
        open={followListOpen}
        onOpenChange={setFollowListOpen}
        tab={followListTab}
        onTabChange={setFollowListTab}
        userId={profile.user_id}
        followersCount={followersCount}
        followingCount={followingCount}
      />
    </div>
  );
};

export default Profile;
