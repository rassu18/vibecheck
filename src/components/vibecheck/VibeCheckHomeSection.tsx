"use client";

import React, { useState } from "react";
import { useProfile } from "@/lib/hooks/useProfile";
import { useSquadsList } from "@/lib/hooks/useSquadsList";
import { ProfileStatsBar } from "@/components/vibecheck/ProfileStatsBar";
import { SquadsDashboard } from "@/components/vibecheck/SquadsDashboard";
import { CreateGroupModal } from "@/components/CreateGroupModal";
import { ProfileSetupModal } from "@/components/ProfileSetupModal";
import { CreateGroupButton } from "@/components/CreateGroupButton";

export function VibeCheckHomeSection() {
  const { user, profile, isLoading: isAuthLoading, initializeGuest, updateProfile } =
    useProfile();
  const { squads, isLoading: isSquadsLoading, refreshSquads } = useSquadsList(
    user,
    isAuthLoading
  );

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);

  const handleCreateClick = () => {
    if (!user || !profile) {
      setIsOnboardingOpen(true);
      return;
    }
    setIsCreateModalOpen(true);
  };

  if (isAuthLoading || !user || !profile) {
    return (
      <section aria-label="Get Started" className="w-full max-w-md mx-auto mb-8 sm:mb-10 min-w-0">
        <CreateGroupButton />
      </section>
    );
  }

  return (
    <section
      aria-label="VibeCheck Squads Dashboard"
      data-testid="vibecheck-home-section"
      className="w-full max-w-2xl mx-auto mb-10 space-y-5"
    >
      <ProfileStatsBar
        profile={profile}
        initializeGuest={initializeGuest}
        updateProfile={updateProfile}
      />

      <SquadsDashboard
        squads={squads}
        isLoading={isSquadsLoading}
        onCreateSquadClick={handleCreateClick}
      />

      <ProfileSetupModal
        isOpen={isOnboardingOpen}
        onClose={() => setIsOnboardingOpen(false)}
        initializeGuest={async (name, avatar) => {
          const created = await initializeGuest(name, avatar);
          if (created) {
            setIsOnboardingOpen(false);
            setIsCreateModalOpen(true);
          }
          return created;
        }}
        updateProfile={updateProfile}
      />

      <CreateGroupModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          void refreshSquads();
        }}
      />
    </section>
  );
}
