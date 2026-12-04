"use client";
import { createContext, useContext, useState, type ReactNode, type Dispatch, type SetStateAction } from "react";
import type { ProfileScreenData } from "@/features/company-profile/company-profile-screen";
import type { BidAlert } from "@/data/bid-alerts/client";
type PreviewState = { profile: ProfileScreenData; setProfile: Dispatch<SetStateAction<ProfileScreenData>>; alerts: BidAlert[]; setAlerts: Dispatch<SetStateAction<BidAlert[]>> };
const Context = createContext<PreviewState | null>(null);
export function PreviewProvider({ children, initialProfile, initialAlerts }: { children: ReactNode; initialProfile: ProfileScreenData; initialAlerts: BidAlert[] }) {
  const [profile, setProfile] = useState(initialProfile), [alerts, setAlerts] = useState(initialAlerts);
  return <Context.Provider value={{ profile, setProfile, alerts, setAlerts }}>{children}</Context.Provider>;
}
export function useReferencePreview() { const value = useContext(Context); if (!value) throw new Error("PreviewProvider required"); return value; }
