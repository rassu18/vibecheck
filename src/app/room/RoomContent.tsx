"use client";

import React from "react";
import { useSearchParams } from "next/navigation";
import { RoomLobbyView } from "@/components/RoomLobbyView";

export function RoomContent() {
  const searchParams = useSearchParams();
  const groupId = searchParams.get("id") || searchParams.get("groupId") || "";

  return <RoomLobbyView groupId={groupId} />;
}
