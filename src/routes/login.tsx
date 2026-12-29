import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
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
  head: () => ({ meta: [{ title: "Sign in — ShopPilot AI" }] }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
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

  const handleUseDemo = () => {
    setEmail("demo@shoppilot.ai");
    setPassword("Demo@123");
    setTouched({ email: false, password: false });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched({ email: true, password: true });

    if (!email.trim() || !password || errors.email) return;

    try {
      setLoading(true);
      await login(email.trim(), password, rememberMe);
      toast.success("Welcome back", {
        description: "You are signed in to your shop dashboard.",
      });
      void navigate({ to: "/dashboard" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Login failed";
      if (message === "No account found. Create an account to continue.") {
        toast.error(message, {
          action: {
            label: "Create Account",
            onClick: () => void navigate({ to: "/register" }),
          },
        });
      } else {
        toast.error(message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Billing, stock and dues in one place"
      subtitle="Sign in to open today's day book."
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
                checked={rememberMe}
                onCheckedChange={(checked) => setRememberMe(checked === true)}
                disabled={loading}
              />
              <Label htmlFor="rememberMe" className="text-sm font-normal text-muted-foreground">
                Remember me for 30 days
              </Label>
            </div>
            <Link
              to="/forgot-password"
              className="text-sm font-medium text-primary hover:text-primary/80"
            >
              Forgot password?
            </Link>
          </div>

          <AuthSubmitButton loading={loading}>Sign in</AuthSubmitButton>

          <p className="pt-1 text-center text-sm text-muted-foreground">
            New to ShopPilot?{" "}
            <Link to="/register" className="font-medium text-primary hover:text-primary/80">
              Create an account
            </Link>
          </p>
        </form>

        <div className="mt-8 border-t border-border pt-6">
          <h2 className="text-lg font-semibold">Just looking?</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Fill in the demo shop's details, then sign in to explore it with sample data.
          </p>
          <Button type="button" variant="outline" className="mt-3 h-11 w-full" onClick={handleUseDemo}>
            Use the demo shop
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
}
