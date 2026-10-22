"use client";

import React from "react";
import { useSearchParams } from "next/navigation";
import { JoinGroupFlow } from "@/components/JoinGroupFlow";

export function JoinGroupContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  return <JoinGroupFlow initialToken={token} />;
}
