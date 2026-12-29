import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthFormField } from "@/components/auth/AuthFormField";
import { AuthSubmitButton } from "@/components/auth/AuthFormExtras";
import { redirectIfAuthenticated } from "@/lib/auth-guard";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

export const Route = createFileRoute("/register")({
  beforeLoad: () => redirectIfAuthenticated(),
  head: () => ({ meta: [{ title: "Create account — ShopPilot AI" }] }),
  component: RegisterPage,
});

function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shopName, setShopName] = useState("");
  const [loading, setLoading] = useState(false);

  const [touched, setTouched] = useState({
    name: false,
    email: false,
    password: false,
  });

  const errors = useMemo(() => {
    const next: { name?: string; email?: string; password?: string } = {};
    if (touched.name && !name.trim()) next.name = "Full name is required";
    if (touched.email && !email.trim()) next.email = "Email is required";
    else if (touched.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Enter a valid email address";
    }
    if (touched.password && password.length < 8) {
      next.password = "Password must be at least 8 characters";
    }
    return next;
  }, [name, email, password, touched]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched({ name: true, email: true, password: true });

    if (!name.trim() || !email.trim() || password.length < 8 || errors.email) return;

    try {
      setLoading(true);
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
        shopName: shopName.trim(),
      });
      toast.success("Account created", {
        description: "Your shop workspace is ready.",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Your shop, ready in a minute"
      subtitle="Add a few products and make your first bill."
    >
      <div>
        <div className="mb-6">
          <h1 className="text-3xl font-semibold">Create your account</h1>
        </div>

        <form method="post" onSubmit={handleSubmit} className="space-y-4">
          <AuthFormField
            label="Full name"
            name="name"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
            error={errors.name}
            placeholder="Your name"
            disabled={loading}
          />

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
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
            error={errors.password}
            hint={!errors.password ? "Use at least 8 characters" : undefined}
            placeholder="Create a password"
            disabled={loading}
          />

          <AuthFormField
            label="Shop name"
            name="shopName"
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            placeholder="Optional — defaults to your name's shop"
            disabled={loading}
          />

          <AuthSubmitButton loading={loading}>Create account</AuthSubmitButton>

          <p className="pt-1 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link
              to="/login"
              className="inline-flex min-h-11 items-center font-medium text-primary hover:text-primary/80"
            >
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </AuthLayout>
  );
}
