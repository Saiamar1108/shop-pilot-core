import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthFormField } from "@/components/auth/AuthFormField";
import { AuthSubmitButton } from "@/components/auth/AuthFormExtras";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { redirectIfAuthenticated } from "@/lib/auth-guard";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

export const Route = createFileRoute("/login")({
  beforeLoad: () => redirectIfAuthenticated(),
  // ?demo=true goes straight into the demo shop
  validateSearch: (search: Record<string, unknown>): { demo?: boolean } =>
    search.demo === true ? { demo: true } : {},
  head: () => ({ meta: [{ title: "Sign in — ShopPilot AI" }] }),
  component: LoginPage,
});

// The demo shop is public, and its details are meant to be shared.
const DEMO = { email: "demo@shoppilot.ai", password: "Demo@123" };

function LoginPage() {
  const navigate = useNavigate();
  const { demo } = Route.useSearch();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState({ email: false, password: false });

  const errors = useMemo(() => {
    const next: { email?: string; password?: string } = {};
    if (touched.email && !email.trim()) next.email = "Email is required";
    else if (touched.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Enter a valid email address";
    }
    if (touched.password && !password) next.password = "Password is required";
    return next;
  }, [email, password, touched]);

  const signIn = useCallback(
    async (details: { email: string; password: string }, remember: boolean) => {
      setLoading(true);
      try {
        await login(details.email, details.password, remember); // opens the first page itself
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "You are not signed in. Try again.";
        if (/no account found/i.test(message)) {
          toast.error("There is no shop with that email.", {
            action: {
              label: "Create one",
              onClick: () => void navigate({ to: "/register" }),
            },
          });
        } else {
          toast.error(message);
        }
      } finally {
        setLoading(false);
      }
    },
    [login, navigate],
  );

  const started = useRef(false);
  useEffect(() => {
    if (!demo || started.current) return;
    started.current = true;
    void signIn(DEMO, false);
  }, [demo, signIn]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setTouched({ email: true, password: true });
    if (!email.trim() || !password || errors.email) return;
    void signIn({ email: email.trim(), password }, rememberMe);
  };

  return (
    <AuthLayout
      title="Billing, stock and dues in one place"
      subtitle="Sign in to see how today is going."
    >
      <div>
        <div className="mb-6">
          <h1 className="text-3xl font-semibold">Sign in</h1>
        </div>

        <form method="post" onSubmit={handleSubmit} className="space-y-4">
          <AuthFormField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
            error={errors.email}
            placeholder="you@yourshop.com"
            disabled={loading}
          />

          <AuthFormField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
            error={errors.password}
            placeholder="Enter your password"
            disabled={loading}
          />

          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <Checkbox
                id="rememberMe"
                className="relative h-5 w-5 after:absolute after:-inset-3"
                checked={rememberMe}
                onCheckedChange={(checked) => setRememberMe(checked === true)}
                disabled={loading}
              />
              <Label
                htmlFor="rememberMe"
                className="flex min-h-11 items-center text-sm font-normal text-muted-foreground"
              >
                Remember me for 30 days
              </Label>
            </div>
            <Link
              to="/forgot-password"
              className="inline-flex min-h-11 items-center font-medium text-primary hover:text-primary/80 text-sm"
            >
              Forgot password?
            </Link>
          </div>

          <AuthSubmitButton loading={loading}>Sign in</AuthSubmitButton>

          <p className="pt-1 text-center text-sm text-muted-foreground">
            New to ShopPilot?{" "}
            <Link
              to="/register"
              className="inline-flex min-h-11 items-center font-medium text-primary hover:text-primary/80"
            >
              Create an account
            </Link>
          </p>
        </form>

        <div className="mt-8 border-t border-border pt-6">
          <h2 className="text-lg font-semibold">Just looking?</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The demo shop has sample customers, bills and stock. Change anything you like.
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-3 h-11 w-full"
            disabled={loading}
            onClick={() => void signIn(DEMO, false)}
          >
            Open the demo shop
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
}
