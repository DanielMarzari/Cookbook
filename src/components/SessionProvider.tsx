'use client';

import { createContext, useContext } from 'react';

/**
 * Who is signed in, for client components that are too deep to be handed it.
 *
 * The layout already resolves the session on the server; this just carries the
 * answer down so a component can decide not to render rather than render and
 * be refused. A panel that fetches an endpoint it is not allowed to reach
 * leaves a hole in the page and a pair of 403s in the console — the fix is for
 * it never to ask.
 *
 * This is for SHAPE, not for safety. Nothing here is trusted: the proxy and the
 * route handlers decide what anyone may actually have.
 */
export interface SessionInfo {
  role: 'owner' | 'member';
  displayName: string;
}

const SessionContext = createContext<SessionInfo>({ role: 'owner', displayName: '' });

export function SessionProvider({
  value,
  children,
}: {
  value: SessionInfo;
  children: React.ReactNode;
}) {
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionInfo {
  return useContext(SessionContext);
}

/** Shorthand for the common question. */
export function useIsOwner(): boolean {
  return useContext(SessionContext).role === 'owner';
}
