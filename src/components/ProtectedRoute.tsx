import { useEffect, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useAuth, signOut } from "@/lib/auth";
import { useOrgMemberships } from "@/hooks/use-current-org";
import { AppShell } from "./AppShell";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { data: memberships, isLoading: loadingOrgs } = useOrgMemberships();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      navigate({ to: "/auth", replace: true });
    }
  }, [loading, user, navigate]);

  if (loading || !user || loadingOrgs || !memberships) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-muted-foreground text-sm">Bezig met laden…</div>
      </div>
    );
  }

  if (memberships.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="max-w-md text-center space-y-4">
          <h1 className="font-heading text-xl font-bold">Geen toegang tot de Happybeez Social Studio</h1>
          <p className="text-sm text-muted-foreground">
            Dit account ({user.email}) is niet geautoriseerd. Vraag een beheerder om je toe te voegen.
          </p>
          <button
            onClick={async () => {
              await signOut();
              navigate({ to: "/auth" });
            }}
            className="rounded-full bg-signal text-white px-5 py-2.5 text-sm font-bold"
          >
            Uitloggen
          </button>
        </div>
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
