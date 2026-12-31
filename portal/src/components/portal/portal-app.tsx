"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  CircleAlert,
  FileCode2,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { IdentityPill, Logo, PortalNav } from "@/components/portal/chrome";
import { Overview } from "@/components/portal/overview";
import { ResourceDialog, type ResourceDialogState } from "@/components/portal/resource-dialogs";
import { ResourceWorkspace } from "@/components/portal/resource-workspace";
import { TopologyGraph } from "@/components/portal/topology-graph";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  ApiError,
  applyPortalResource,
  bearerIdentity,
  deletePortalResource,
  errorMessage,
  fetchMe,
  fetchOverview,
  fetchSession,
  logoutPortal,
  refreshPortalSession,
  RESOURCE_TABS,
  validNamespaceName,
  type ApiAuth,
  type KubeObject,
  type OverviewResponse,
  type ResourceKey,
  type SessionResponse,
  type WorkspaceTab,
} from "@/lib/portal";
import { buildNamespaceTopology } from "@/lib/topology";

const BEARER_STORAGE_KEY = "edge_bearer";
const NAMESPACE_STORAGE_KEY = "edge_namespace";

interface DeleteTarget {
  key: ResourceKey;
  name: string;
}

function sessionAsMe(session: SessionResponse): SessionResponse {
  return { ...session, authMode: "session" };
}

function unauthorizedMessage(status: number, message: string, bearer: boolean): string {
  if (status === 401) {
    return bearer ? `${message}. Check or replace your bearer token.` : `${message}. Sign in again.`;
  }
  return message;
}

function LoadingScreen() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 py-28 text-muted-foreground">
      <Loader2 className="size-7 animate-spin text-primary" />
      <div className="space-y-1 text-center">
        <p className="text-sm font-medium text-foreground">Checking your session</p>
        <p className="text-xs">The Portal never loads a shared administrator credential.</p>
      </div>
    </div>
  );
}

export function PortalApp() {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [bearerToken, setBearerToken] = useState("");
  const [me, setMe] = useState<SessionResponse | null>(null);
  const [namespaceInput, setNamespaceInput] = useState("");
  const [namespace, setNamespace] = useState("");
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [tab, setTab] = useState<WorkspaceTab>("backends");
  const [loadingNamespace, setLoadingNamespace] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [nsError, setNsError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<ResourceDialogState>({
    open: false,
    mode: "create",
    resourceKey: "backends",
  });
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [tokenDialogOpen, setTokenDialogOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [authTokenInput, setAuthTokenInput] = useState("");
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const loadSequence = useRef(0);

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
      let storedNamespace = "";
      try {
        storedToken = sessionStorage.getItem(BEARER_STORAGE_KEY) ?? "";
        storedNamespace = localStorage.getItem(NAMESPACE_STORAGE_KEY) ?? "";
      } catch {
        // Storage can be disabled; the portal still works with in-memory state.
      }
      let queryNamespace = "";
      try {
        queryNamespace = new URLSearchParams(window.location.search).get("namespace") ?? "";
      } catch {
        // Ignore malformed URLs.
      }
      const initialNamespace = validNamespaceName(queryNamespace)
        ? queryNamespace
        : validNamespaceName(storedNamespace)
          ? storedNamespace
          : "";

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
              // Ignore storage failures.
            }
            bootError = "Your saved bearer token was rejected. Sign in with OIDC or enter a new token.";
          } else {
            nextMe = { authenticated: true, authMode: "bearer" };
            bootError = errorMessage(error);
          }
        }
      }
      if (!nextMe && activeSession) {
        nextMe = sessionAsMe(activeSession);
      }
      if (cancelled) return;

      setSession(activeSession);
      setBearerToken(activeToken);
      setMe(nextMe);
      setNamespaceInput(initialNamespace);
      setAuthError(bootError);

      if (nextMe && initialNamespace) {
        const initialAuth: ApiAuth = activeToken
          ? { bearerToken: activeToken, csrfToken: "" }
          : { bearerToken: "", csrfToken: activeSession?.csrfToken ?? "" };
        try {
          const data = await fetchOverview(initialNamespace, initialAuth);
          if (cancelled) return;
          setNamespace(initialNamespace);
          setOverview(data);
          try {
            localStorage.setItem(NAMESPACE_STORAGE_KEY, initialNamespace);
          } catch {
            // Ignore storage failures.
          }
        } catch (error) {
          if (cancelled) return;
          if (error instanceof ApiError && error.status === 401) {
            if (activeToken) {
              setNsError(unauthorizedMessage(error.status, error.message, true));
              setTokenDialogOpen(true);
            } else {
              setSession(null);
              setMe(null);
              setAuthError("Your session expired. Sign in again.");
            }
          } else {
            setNsError(errorMessage(error));
          }
        }
      }
      if (!cancelled) setBooting(false);
    }

    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadNamespace = useCallback(
    async (rawNamespace: string, options: { auth?: ApiAuth; silent?: boolean } = {}): Promise<OverviewResponse | null> => {
      const target = rawNamespace.trim();
      if (!validNamespaceName(target)) {
        setNsError("Namespace must be a lowercase DNS label (for example retail-prod).");
        return null;
      }
      const requestAuth = options.auth ?? auth;
      const sequence = ++loadSequence.current;
      setLoadingNamespace(true);
      setNsError(null);
      try {
        const data = await fetchOverview(target, requestAuth);
        if (sequence !== loadSequence.current) return data;
        setNamespace(target);
        setNamespaceInput(target);
        setOverview(data);
        setAuthError(null);
        try {
          localStorage.setItem(NAMESPACE_STORAGE_KEY, target);
        } catch {
          // Ignore storage failures.
        }
        try {
          const url = new URL(window.location.href);
          url.searchParams.set("namespace", target);
          window.history.replaceState(null, "", url.toString());
        } catch {
          // Ignore history failures.
        }
        if (!options.silent) {
          toast.success(`Loaded Namespace ${target}`);
        }
        return data;
      } catch (error) {
        if (sequence !== loadSequence.current) return null;
        if (error instanceof ApiError && error.status === 401) {
          if (requestAuth.bearerToken) {
            setNsError(unauthorizedMessage(error.status, error.message, true));
            setTokenDialogOpen(true);
          } else {
            setSession(null);
            setMe(null);
            setOverview(null);
            setAuthError("Your session expired. Sign in again.");
          }
        } else {
          setNsError(errorMessage(error));
        }
        return null;
      } finally {
        if (sequence === loadSequence.current) setLoadingNamespace(false);
      }
    },
    [auth],
  );

  const handleNamespaceSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await loadNamespace(namespaceInput);
  };

  const reloadCurrentNamespace = useCallback(
    async (silent = true) => {
      if (!namespace) return;
      const ok = await loadNamespace(namespace, { silent });
      if (ok && !silent) toast.success("Namespace refreshed");
    },
    [loadNamespace, namespace],
  );

  const handleLogin = () => {
    const returnTo = `${window.location.pathname}${window.location.search}`;
    const loginUrl = new URL("/auth/login", window.location.origin);
    loginUrl.searchParams.set("return_to", returnTo);
    window.location.assign(loginUrl.toString());
  };

  const handleSessionRefresh = async () => {
    if (!session) return;
    setAuthBusy(true);
    try {
      const updated = await refreshPortalSession({
        bearerToken: "",
        csrfToken: session.csrfToken ?? "",
      });
      const next = sessionAsMe(updated);
      setSession(next);
      setMe(next);
      setAuthError(null);
      toast.success("Session refreshed");
      if (namespace) await reloadCurrentNamespace(true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSession(null);
        setMe(null);
        setOverview(null);
        setAuthError("Your session expired. Sign in again.");
      } else {
        toast.error("Could not refresh the session", { description: errorMessage(error) });
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    if (!session) return;
    setAuthBusy(true);
    try {
      await logoutPortal({ bearerToken: "", csrfToken: session.csrfToken ?? "" });
      setSession(null);
      setMe(null);
      setOverview(null);
      setAuthError(null);
      setNsError(null);
      toast.success("Signed out");
    } catch (error) {
      toast.error("Could not sign out", { description: errorMessage(error) });
    } finally {
      setAuthBusy(false);
    }
  };

  const applyBearerToken = async (rawToken: string): Promise<boolean> => {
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
        // Ignore storage failures.
      }
      setBearerToken(token);
      setMe(nextMe);
      setAuthError(null);
      toast.success("Bearer token applied", {
        description: "Requests now run as this Kubernetes identity.",
      });

      const target = namespace || namespaceInput.trim();
      if (validNamespaceName(target)) {
        await loadNamespace(target, { auth: { bearerToken: token, csrfToken: "" }, silent: true });
      }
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
  };

  const handleAuthScreenToken = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ok = await applyBearerToken(authTokenInput);
    if (ok) setAuthTokenInput("");
  };

  const openTokenDialog = () => {
    setTokenInput("");
    setTokenError(null);
    setTokenDialogOpen(true);
  };

  const handleTokenDialogSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ok = await applyBearerToken(tokenInput);
    if (ok) {
      setTokenDialogOpen(false);
      setTokenInput("");
    }
  };

  const handleClearToken = async () => {
    try {
      sessionStorage.removeItem(BEARER_STORAGE_KEY);
    } catch {
      // Ignore storage failures.
    }
    setBearerToken("");
    setTokenError(null);
    const nextMe = session ? sessionAsMe(session) : null;
    setMe(nextMe);
    toast.success("Bearer token cleared");
    if (session && namespace) {
      await loadNamespace(namespace, {
        auth: { bearerToken: "", csrfToken: session.csrfToken ?? "" },
        silent: true,
      });
    } else {
      setOverview(null);
      setNamespace("");
      setNsError(null);
    }
  };

  const handleApplyResource = async (resourceKey: ResourceKey, name: string, object: KubeObject) => {
    if (!namespace) throw new Error("Load a Tenant Namespace first.");
    try {
      await applyPortalResource(namespace, resourceKey, object, auth);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        if (isBearer) setNsError(unauthorizedMessage(error.status, error.message, true));
        else {
          setSession(null);
          setMe(null);
          setOverview(null);
          setAuthError("Your session expired. Sign in again.");
        }
      }
      throw error;
    }
    toast.success(`Applied ${name}`, {
      description: `${RESOURCE_TABS.find((item) => item.key === resourceKey)?.shortTitle ?? resourceKey} · ${namespace}`,
    });
    await loadNamespace(namespace, { silent: true });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !namespace) return;
    const target = deleteTarget;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deletePortalResource(namespace, target.key, target.name, auth);
      toast.success(`Deleted ${target.name}`);
      setDeleteTarget(null);
      // CRD controllers (for example Envoy Gateway) may hold finalizers, so
      // the object can remain briefly with a deletionTimestamp. Poll until it
      // disappears from the Namespace overview instead of leaving a stale row.
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const data = await loadNamespace(namespace, { silent: true });
        const stillPresent = data?.resources?.[target.key]?.items?.some((item) => item.metadata.name === target.name);
        if (!stillPresent) break;
        await new Promise((resolve) => setTimeout(resolve, 800));
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && isBearer) {
        setNsError(unauthorizedMessage(error.status, error.message, true));
      }
      setDeleteError(errorMessage(error));
    } finally {
      setDeleting(false);
    }
  };

  const openCreateDialog = () => {
    if (tab === "events") return;
    setDialog({ open: true, mode: "create", resourceKey: tab, item: null });
  };

  const openApplyDialog = () => {
    if (tab === "events") return;
    setDialog({ open: true, mode: "apply", resourceKey: tab, item: null });
  };

  const openEditDialog = (item: KubeObject) => {
    if (tab === "events") return;
    setDialog({ open: true, mode: "edit", resourceKey: tab, item });
  };

  const openDeleteDialog = (item: KubeObject) => {
    if (tab === "events") return;
    setDeleteError(null);
    setDeleteTarget({ key: tab, name: item.metadata.name });
  };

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

  const deleteTab = deleteTarget ? RESOURCE_TABS.find((item) => item.key === deleteTarget.key) : null;

  const namespaceGraph = useMemo(
    () => (overview && namespace ? buildNamespaceTopology(namespace, overview) : null),
    [namespace, overview],
  );

  if (booting) {
    return (
      <div className="flex min-h-screen flex-col">
        <header className="border-b bg-background/90">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center px-4 sm:px-6 lg:px-8">
            <Logo />
          </div>
        </header>
        <LoadingScreen />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:h-16 lg:flex-nowrap lg:py-0 lg:px-8">
          <Logo />
          <PortalNav active="namespace" />
          {authenticated ? (
            <form onSubmit={handleNamespaceSubmit} className="order-3 flex w-full items-center gap-2 lg:order-none lg:ml-2 lg:w-auto">
              <Label htmlFor="namespace-header" className="sr-only">
                Tenant Namespace
              </Label>
              <div className="relative flex-1 lg:w-48 xl:w-56">
                <Boxes className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="namespace-header"
                  value={namespaceInput}
                  onChange={(event) => setNamespaceInput(event.target.value)}
                  placeholder="retail-prod"
                  spellCheck={false}
                  autoComplete="off"
                  className="h-9 w-full bg-background pl-8 font-mono text-xs lg:w-48 xl:w-56"
                  aria-label="Tenant Namespace"
                />
              </div>
              <Button type="submit" variant="secondary" size="sm" className="h-9" disabled={loadingNamespace}>
                {loadingNamespace ? <Loader2 className="size-3.5 animate-spin" /> : <ArrowRight className="size-3.5" />}
                Load
              </Button>
            </form>
          ) : null}
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            {authenticated ? (
              <>
                <IdentityPill bearer={isBearer} name={identity.name} detail={identity.detail} />
                {isBearer ? (
                  <>
                    <Button variant="outline" size="sm" onClick={openTokenDialog}>
                      <KeyRound className="size-3.5" />
                      <span className="hidden sm:inline">Change token</span>
                    </Button>
                    <Button variant="ghost" size="sm" onClick={handleClearToken}>
                      <X className="size-3.5" />
                      <span className="hidden sm:inline">Clear</span>
                    </Button>
                  </>
                ) : (
                  <>
                    <Button variant="ghost" size="sm" onClick={handleSessionRefresh} disabled={authBusy}>
                      <RefreshCw className={authBusy ? "size-3.5 animate-spin" : "size-3.5"} />
                      <span className="hidden lg:inline">Refresh</span>
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleLogout} disabled={authBusy}>
                      <LogOut className="size-3.5" />
                      <span className="hidden sm:inline">Sign out</span>
                    </Button>
                  </>
                )}
              </>
            ) : (
              <>
                <Button variant="ghost" size="sm" onClick={openTokenDialog}>
                  <KeyRound className="size-3.5" />
                  Use token
                </Button>
                <Button size="sm" onClick={handleLogin}>
                  <LogIn className="size-3.5" />
                  Sign in
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {!authenticated ? (
        <main className="relative flex-1 overflow-hidden">
          <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_50%_0%,color-mix(in_oklch,var(--primary)_12%,transparent),transparent)]" />
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:px-8 lg:py-20">
            <section className="grid gap-6">
              <Badge variant="outline" className="w-fit gap-1.5 bg-background px-2.5 py-1">
                <Sparkles className="size-3 text-primary" />
                Kubernetes-native · per-user credentials
              </Badge>
              <div className="space-y-4">
                <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
                  Edge Platform
                  <span className="block bg-gradient-to-r from-primary to-primary/50 bg-clip-text text-transparent">Portal</span>
                </h1>
                <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                  Manage Backends, certificates, shared listeners, dedicated Gateways, HTTPRoutes and egress
                  policies in your Tenant Namespace — as yourself.
                </p>
              </div>
              <ul className="grid gap-3 text-sm">
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <ShieldCheck className="size-4" />
                  </span>
                  <div>
                    <div className="font-medium">Your credential, end to end</div>
                    <div className="text-muted-foreground">
                      Every request is authorized by Kubernetes RBAC and Kyverno as your identity. There is no shared
                      administrator credential.
                    </div>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <FileCode2 className="size-4" />
                  </span>
                  <div>
                    <div className="font-medium">Conflict-aware server-side apply</div>
                    <div className="text-muted-foreground">
                      Writes use field manager <code className="font-mono text-xs">edge-portal</code> with{" "}
                      <code className="font-mono text-xs">force=false</code>, so field ownership conflicts and
                      admission errors are surfaced instead of overwritten.
                    </div>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Server className="size-4" />
                  </span>
                  <div>
                    <div className="font-medium">Kubernetes is the source of truth</div>
                    <div className="text-muted-foreground">
                      No portal database or routing payload. DNS records and TLS Secrets stay team-managed with
                      kubectl or your own automation.
                    </div>
                  </div>
                </li>
              </ul>
            </section>

            <Card className="w-full shadow-lg shadow-foreground/5">
              <CardHeader className="gap-1.5">
                <CardTitle className="text-xl">Sign in to continue</CardTitle>
                <CardDescription>Use your organization account or a short-lived Kubernetes bearer token.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-5">
                {authError ? (
                  <Alert variant="destructive">
                    <CircleAlert />
                    <AlertTitle>Previous authentication failed</AlertTitle>
                    <AlertDescription>{authError}</AlertDescription>
                  </Alert>
                ) : null}
                <Button size="lg" className="w-full" onClick={handleLogin}>
                  <LogIn className="size-4" />
                  Sign in with OIDC
                </Button>
                <div className="flex items-center gap-3">
                  <Separator className="flex-1" />
                  <span className="text-xs uppercase tracking-wider text-muted-foreground">or use a bearer token</span>
                  <Separator className="flex-1" />
                </div>
                <form onSubmit={handleAuthScreenToken} className="grid gap-2">
                  <Label htmlFor="auth-bearer-token">Kubernetes bearer token</Label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="auth-bearer-token"
                      type="password"
                      value={authTokenInput}
                      onChange={(event) => {
                        setAuthTokenInput(event.target.value);
                        setTokenError(null);
                      }}
                      placeholder="Short-lived token for a Tenant member"
                      autoComplete="off"
                      spellCheck={false}
                      className="font-mono text-xs"
                    />
                    <Button type="submit" variant="secondary" disabled={tokenBusy}>
                      {tokenBusy ? <Loader2 className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />}
                      Use token
                    </Button>
                  </div>
                  {tokenError ? (
                    <p className="text-xs text-destructive" role="alert">
                      {tokenError}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Kept only in this tab&apos;s sessionStorage. Requests are executed as the token&apos;s Kubernetes
                      identity.
                    </p>
                  )}
                </form>
              </CardContent>
              <CardFooter className="text-xs text-muted-foreground">
                <LockIcon />
                <span className="ml-2">
                  OIDC uses authorization code + PKCE. Refresh tokens remain server-side in an HttpOnly cookie session.
                </span>
              </CardFooter>
            </Card>
          </div>
        </main>
      ) : (
        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          {authError ? (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertTitle>Authentication notice</AlertTitle>
              <AlertDescription>{authError}</AlertDescription>
            </Alert>
          ) : null}
          {nsError ? (
            <Alert variant="destructive">
              <AlertTriangle />
              <AlertTitle>Could not load Namespace</AlertTitle>
              <AlertDescription className="flex flex-wrap items-center gap-3">
                <span>{nsError}</span>
                {isBearer ? (
                  <Button variant="outline" size="sm" onClick={openTokenDialog}>
                    Replace token
                  </Button>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}

          {!overview ? (
            <section className="mx-auto flex max-w-3xl flex-col items-center gap-6 py-10 text-center sm:py-16">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Boxes className="size-7" />
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Open a Tenant Namespace</h1>
                <p className="mx-auto max-w-xl text-muted-foreground">
                  Enter the Namespace created for your team, for example{" "}
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">retail-prod</code>. Access is
                  granted by Capsule Tenant bindings and Kubernetes RBAC for your identity.
                </p>
              </div>
              <form onSubmit={handleNamespaceSubmit} className="flex w-full max-w-lg flex-col gap-2 sm:flex-row">
                <Label htmlFor="namespace-empty" className="sr-only">
                  Tenant Namespace
                </Label>
                <Input
                  id="namespace-empty"
                  value={namespaceInput}
                  onChange={(event) => setNamespaceInput(event.target.value)}
                  placeholder="retail-prod"
                  spellCheck={false}
                  autoComplete="off"
                  className="h-11 bg-background font-mono"
                  autoFocus
                />
                <Button type="submit" size="lg" className="h-11" disabled={loadingNamespace}>
                  {loadingNamespace ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
                  Load Namespace
                </Button>
              </form>
              <div className="grid w-full gap-3 pt-4 text-left sm:grid-cols-3">
                {[
                  {
                    icon: ShieldCheck,
                    title: "Protected metadata",
                    text: "See metadata-ready, Tenant entitlements, zones and quota usage.",
                  },
                  {
                    icon: Server,
                    title: "Resources",
                    text: "Backends, Issuers, Certificates, Listeners, Gateways, Routes and egress.",
                  },
                  {
                    icon: FileCode2,
                    title: "Raw YAML",
                    text: "Apply, edit or delete Kubernetes objects with conflict reporting.",
                  },
                ].map((item) => (
                  <Card key={item.title} size="sm" className="bg-card/60">
                    <CardHeader>
                      <item.icon className="size-4 text-primary" />
                      <CardTitle>{item.title}</CardTitle>
                      <CardDescription className="text-xs leading-relaxed">{item.text}</CardDescription>
                    </CardHeader>
                  </Card>
                ))}
              </div>
            </section>
          ) : (
            <>
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-mono text-xl font-semibold tracking-tight sm:text-2xl">{namespace}</h1>
                  <Badge variant="secondary">Tenant Namespace</Badge>
                  {isBearer ? (
                    <Badge variant="outline" className="gap-1">
                      <KeyRound className="size-3" />
                      {identity.name}
                    </Badge>
                  ) : null}
                </div>
                <p className="text-sm text-muted-foreground">
                  Observe status and manage supported Kubernetes objects. DNS and TLS Secrets remain team-managed.
                </p>
              </div>

              <Overview namespaceName={namespace} overview={overview} />

              {namespaceGraph ? (
                <TopologyGraph
                  graph={namespaceGraph}
                  title={`${namespace} resource graph & netflow`}
                  description="Client hostname → listener/Gateway → HTTPRoute → Backend → origin flow, with TLS, Issuer and Cilium egress policy references and blocked default-deny paths."
                  graphHeight="h-[620px]"
                  emptyMessage="Create a Backend, ListenerSet, Gateway or HTTPRoute to see the namespace resource graph and traffic flow."
                />
              ) : null}

              <ResourceWorkspace
                namespace={namespace}
                overview={overview}
                tab={tab}
                loading={loadingNamespace}
                onTabChange={setTab}
                onRefresh={() => void reloadCurrentNamespace(false)}
                onNew={openCreateDialog}
                onApplyJson={openApplyDialog}
                onEdit={openEditDialog}
                onDelete={openDeleteDialog}
              />
            </>
          )}
        </main>
      )}

      <footer className="border-t bg-muted/20">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-1.5 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-3.5 text-emerald-600" />
            <span>
              Mutations apply as your Kubernetes identity · field manager{" "}
              <code className="font-mono">edge-portal</code> · force=false
            </span>
          </div>
          <span>Secrets, RBAC, workloads and ClusterIssuers are intentionally not exposed by the Portal API.</span>
        </div>
      </footer>

      {dialog.open ? (
        <ResourceDialog
          key={`${dialog.mode}-${dialog.resourceKey}-${dialog.item?.metadata.name ?? "new"}-${namespace}`}
          dialog={dialog}
          namespace={namespace}
          existingNames={overview?.resources?.[dialog.resourceKey]?.items?.map((item) => item.metadata.name) ?? []}
          onOpenChange={(open) => setDialog((current) => ({ ...current, open }))}
          onApply={handleApplyResource}
        />
      ) : null}

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
                <Trash2 className="size-4" />
              </span>
              Delete {deleteTab?.singularTitle.toLowerCase() ?? "resource"}
            </DialogTitle>
            <DialogDescription>
              This deletes the Kubernetes object as your signed-in identity. It cannot be undone from the Portal.
            </DialogDescription>
          </DialogHeader>
          {deleteError ? (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertTitle>Delete failed</AlertTitle>
              <AlertDescription>{deleteError}</AlertDescription>
            </Alert>
          ) : null}
          {deleteTarget ? (
            <div className="rounded-lg border bg-muted/30 p-3 font-mono text-xs">
              <div className="text-muted-foreground">namespace</div>
              <div className="mb-2 font-medium text-foreground">{namespace}</div>
              <div className="text-muted-foreground">{deleteTab?.shortTitle.toLowerCase() ?? "resource"}</div>
              <div className="font-medium text-foreground">{deleteTarget.name}</div>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              type="button"
              onClick={() => {
                setDeleteTarget(null);
                setDeleteError(null);
              }}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button type="button" onClick={() => void handleConfirmDelete()} disabled={deleting}>
              {deleting ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
              {deleting ? "Deleting…" : "Delete resource"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={tokenDialogOpen}
        onOpenChange={(open) => {
          if (!tokenBusy) {
            setTokenDialogOpen(open);
            if (!open) {
              setTokenInput("");
              setTokenError(null);
            }
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="size-4 text-primary" />
              Use a Kubernetes bearer token
            </DialogTitle>
            <DialogDescription>
              The token is kept only in this tab&apos;s sessionStorage and sent to the Portal backend as{" "}
              <code className="font-mono text-xs">Authorization: Bearer …</code>. It overrides the OIDC session while
              set.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleTokenDialogSubmit} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="dialog-bearer-token">Bearer token</Label>
              <Input
                id="dialog-bearer-token"
                type="password"
                value={tokenInput}
                onChange={(event) => {
                  setTokenInput(event.target.value);
                  setTokenError(null);
                }}
                placeholder="Short-lived token for a Tenant member"
                autoComplete="off"
                spellCheck={false}
                className="font-mono text-xs"
                autoFocus
              />
            </div>
            {tokenError ? (
              <Alert variant="destructive">
                <CircleAlert />
                <AlertTitle>Token not applied</AlertTitle>
                <AlertDescription>{tokenError}</AlertDescription>
              </Alert>
            ) : (
              <p className="text-xs text-muted-foreground">
                Use a short-lived token for a member of the Tenant Namespace. Do not paste administrator credentials to
                bypass RBAC or Kyverno; Kubernetes authorizes every request as that token.
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setTokenDialogOpen(false);
                  setTokenInput("");
                  setTokenError(null);
                }}
                disabled={tokenBusy}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={tokenBusy}>
                {tokenBusy ? <Loader2 className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />}
                {tokenBusy ? "Checking…" : "Use token"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function LockIcon() {
  return <ShieldCheck className="size-4 shrink-0 text-muted-foreground" />;
}
