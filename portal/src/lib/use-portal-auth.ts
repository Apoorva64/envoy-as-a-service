"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  ApiError,
  bearerIdentity,
  errorMessage,
  fetchMe,
  fetchSession,
  logoutPortal,
  refreshPortalSession,
  type ApiAuth,
  type SessionResponse,
} from "./portal";

const BEARER_STORAGE_KEY = "edge_bearer";

function sessionAsMe(session: SessionResponse): SessionResponse {
  return { ...session, authMode: "session" };
}

export function usePortalAuth() {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [bearerToken, setBearerToken] = useState("");
  const [me, setMe] = useState<SessionResponse | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [tokenDialogOpen, setTokenDialogOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);

  const isBearer = Boolean(bearerToken);
  const authenticated = Boolean(me);
  const auth = useMemo<ApiAuth>(
    () => ({ bearerToken, csrfToken: isBearer ? "" : (session?.csrfToken ?? "") }),
    [bearerToken, isBearer, session?.csrfToken],
  );

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      let storedToken = "";
      try {
        storedToken = sessionStorage.getItem(BEARER_STORAGE_KEY) ?? "";
      } catch {
        // storage can be disabled
      }
      const activeSession = await fetchSession();
      if (cancelled) return;
      let activeToken = storedToken;
      let nextMe: SessionResponse | null = null;
      let bootError: string | null = null;
      if (storedToken) {
        try {
          nextMe = await fetchMe({ bearerToken: storedToken, csrfToken: "" });
        } catch (error) {
          if (cancelled) return;
          if (error instanceof ApiError && error.status === 401) {
            activeToken = "";
            try {
              sessionStorage.removeItem(BEARER_STORAGE_KEY);
            } catch {
              // ignore storage failures
            }
            bootError = "Your saved bearer token was rejected. Sign in with OIDC or enter a new token.";
          } else {
            nextMe = { authenticated: true, authMode: "bearer" };
            bootError = errorMessage(error);
          }
        }
      }
      if (!nextMe && activeSession) nextMe = sessionAsMe(activeSession);
      if (cancelled) return;
      setSession(activeSession);
      setBearerToken(activeToken);
      setMe(nextMe);
      setAuthError(bootError);
      setBooting(false);
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  const identity = useMemo(() => {
    if (isBearer) {
      const info = bearerIdentity(me);
      return { name: info.name, detail: info.detail };
    }
    if (!me) return { name: "", detail: "" };
    const name = me.name || me.email || me.subject || "Signed in";
    const detailParts = [me.email && me.email !== name ? me.email : "", ...(me.groups ?? [])].filter(Boolean);
    return { name, detail: detailParts.join(" · ") || "OIDC session" };
  }, [isBearer, me]);

  const login = useCallback(() => {
    const returnTo = `${window.location.pathname}${window.location.search}`;
    const loginUrl = new URL("/auth/login", window.location.origin);
    loginUrl.searchParams.set("return_to", returnTo);
    window.location.assign(loginUrl.toString());
  }, []);

  const expireSession = useCallback((message = "Your session expired. Sign in again.") => {
    setSession(null);
    setMe(null);
    setAuthError(message);
  }, []);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    if (!session) return false;
    setAuthBusy(true);
    try {
      const updated = await refreshPortalSession({ bearerToken: "", csrfToken: session.csrfToken ?? "" });
      const next = sessionAsMe(updated);
      setSession(next);
      setMe(next);
      setAuthError(null);
      toast.success("Session refreshed");
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        expireSession();
      } else {
        toast.error("Could not refresh the session", { description: errorMessage(error) });
      }
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, [expireSession, session]);

  const logout = useCallback(async (): Promise<boolean> => {
    if (!session) return false;
    setAuthBusy(true);
    try {
      await logoutPortal({ bearerToken: "", csrfToken: session.csrfToken ?? "" });
      setSession(null);
      setMe(null);
      setAuthError(null);
      toast.success("Signed out");
      return true;
    } catch (error) {
      toast.error("Could not sign out", { description: errorMessage(error) });
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, [session]);

  const applyBearerToken = useCallback(async (rawToken: string): Promise<boolean> => {
    const token = rawToken.trim();
    if (!token) {
      setTokenError("Paste a Kubernetes bearer token first.");
      return false;
    }
    setTokenBusy(true);
    setTokenError(null);
    try {
      const nextMe = await fetchMe({ bearerToken: token, csrfToken: "" });
      try {
        sessionStorage.setItem(BEARER_STORAGE_KEY, token);
      } catch {
        // ignore storage failures
      }
      setBearerToken(token);
      setMe(nextMe);
      setAuthError(null);
      toast.success("Bearer token applied", { description: "Requests now run as this Kubernetes identity." });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setTokenError("The Kubernetes API rejected this token (401).");
      } else if (error instanceof ApiError && error.status === 503) {
        setTokenError("The session service is not configured with Kubernetes API access (503).");
      } else {
        setTokenError(errorMessage(error));
      }
      return false;
    } finally {
      setTokenBusy(false);
    }
  }, []);

  const openTokenDialog = useCallback(() => {
    setTokenInput("");
    setTokenError(null);
    setTokenDialogOpen(true);
  }, []);

  const closeTokenDialog = useCallback(() => {
    if (tokenBusy) return;
    setTokenDialogOpen(false);
    setTokenInput("");
    setTokenError(null);
  }, [tokenBusy]);

  const submitTokenDialog = useCallback(async () => {
    const ok = await applyBearerToken(tokenInput);
    if (ok) {
      setTokenDialogOpen(false);
      setTokenInput("");
    }
  }, [applyBearerToken, tokenInput]);

  const clearToken = useCallback(async () => {
    try {
      sessionStorage.removeItem(BEARER_STORAGE_KEY);
    } catch {
      // ignore storage failures
    }
    setBearerToken("");
    setTokenError(null);
    setMe(session ? sessionAsMe(session) : null);
    toast.success("Bearer token cleared");
  }, [session]);

  return {
    booting,
    session,
    bearerToken,
    me,
    authError,
    auth,
    isBearer,
    authenticated,
    identity,
    authBusy,
    tokenDialogOpen,
    tokenInput,
    tokenError,
    tokenBusy,
    setTokenInput,
    setTokenError,
    login,
    expireSession,
    refreshSession,
    logout,
    openTokenDialog,
    closeTokenDialog,
    submitTokenDialog,
    applyBearerToken,
    clearToken,
  };
}
