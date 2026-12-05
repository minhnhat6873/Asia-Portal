"use client";

import { useSyncExternalStore } from "react";
import { ApiError } from "@/services/api";
import { getUserSession, type UserAccount } from "@/services/user-auth.service";

/**
 * One shared view of the user-portal session for the whole page (menu, navbar, page
 * gates). Hiding things here is only for the interface: the API refuses guests itself.
 */
export type UserSessionState =
  | { status: "loading"; account: null }
  | { status: "guest"; account: null }
  | { status: "user"; account: UserAccount };

let state: UserSessionState = { status: "loading", account: null };
const listeners = new Set<() => void>();
let checking: Promise<void> | null = null;
let started = false;
// Bumped by sign-in and sign-out: a check that started before is out of date, and its
// answer (e.g. "guest" from just before signing in) must not overwrite the new state.
let generation = 0;

function publish(next: UserSessionState) {
  state = next;
  listeners.forEach((listener) => listener());
}

/** Checks the session with the server. Network or server errors keep the known state. */
export function refreshUserSession(): Promise<void> {
  if (checking) return checking;
  const startedAt = generation;
  let current: Promise<void> | null = null;
  current = (async () => {
    try {
      const account = await getUserSession();
      if (startedAt === generation) publish({ status: "user", account });
    } catch (error) {
      if (startedAt !== generation) return;
      if (error instanceof ApiError && error.status === 401) publish({ status: "guest", account: null });
      // A first check that fails for another reason must not leave pages loading forever.
      else if (state.status === "loading") publish({ status: "guest", account: null });
    } finally {
      if (checking === current) checking = null;
    }
  })();
  checking = current;
  return current;
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  void refreshUserSession();
  const onVisible = () => { if (document.visibilityState === "visible") void refreshUserSession(); };
  window.addEventListener("focus", onVisible);
  window.addEventListener("asia-user-session-changed", () => void refreshUserSession());
  window.setInterval(onVisible, 60_000);
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const serverState: UserSessionState = { status: "loading", account: null };

export function useUserSession(): UserSessionState {
  return useSyncExternalStore(subscribe, () => state, () => serverState);
}

/** Marks the session as signed out right away (before the server round trip). */
export function markSignedOut() {
  generation += 1;
  checking = null;
  publish({ status: "guest", account: null });
}

/**
 * Marks the session as signed in right away with the account the login returned. Without
 * it, the store still said "guest" (e.g. after signing out, or a check started a moment
 * before), so /user sent the person straight back to /login: the sign-in seemed to vanish.
 */
export function markSignedIn(account: UserAccount) {
  generation += 1;
  checking = null;
  publish({ status: "user", account });
}
