import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestPasswordReset } from "@/lib/auth-api";
import { toast } from "sonner";
import { Loader2, ArrowLeft, Mail, CheckCircle2 } from "lucide-react";
import { AuthLayout } from "@/components/auth/AuthLayout";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({ meta: [{ title: "Forgot Password — ShopPilot AI" }] }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      setLoading(true);
      const result = await requestPasswordReset(email);
      setDevToken(result.data.devResetToken || null);
      setSuccess(true);
      toast.success("Reset link generated successfully");
    } catch (error: any) {
      toast.error(error.response?.data?.message || error.message || "Request failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Get back into your shop"
      subtitle="We email you a link to set a new password. It works once, for 15 minutes."
    >
      <div>
        {!success ? (
          <>
            <div className="mb-6">
              <h1 className="text-3xl font-semibold">Forgot Password</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Enter your registered email address. We&apos;ll send you a secure password reset
                link.
              </p>
            </div>

            <form method="post" onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <div className="relative">
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={loading}
                    placeholder="you@yourshop.com"
                    className="pl-9"
                  />
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                </div>
              </div>

              <Button type="submit" className="h-11 w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Sending Reset Link...
                  </>
                ) : (
                  "Send reset link"
                )}
              </Button>

              {devToken && (
                <div className="rounded-lg border border-primary/20 p-3 text-xs bg-primary/5 space-y-1">
                  <p className="font-semibold text-primary">Development Mode Token:</p>
                  <Link
                    to={`/reset-password?token=${devToken}`}
                    className="text-foreground hover:underline break-all block"
                  >
                    http://localhost:5173/reset-password?token={devToken}
                  </Link>
                </div>
              )}

              <div className="pt-2 text-center">
                <Link
                  to="/login"
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
                </Link>
              </div>
            </form>
          </>
        ) : (
          <div className="space-y-6 py-4 text-center">
            <div className="mx-auto h-12 w-12 rounded-full bg-accent-brand/10 text-accent-brand flex items-center justify-center">
              <CheckCircle2 className="h-6 w-6" />
            </div>

            <div className="space-y-2">
              <h3 className="text-xl font-display font-bold text-foreground">Check your email</h3>
              <p className="text-sm text-muted-foreground leading-relaxed font-normal">
                If an account exists for{" "}
                <span className="font-semibold text-foreground">{email}</span>, a secure password
                reset link has been sent.
              </p>
            </div>

            {devToken && (
              <div className="rounded-lg border border-primary/20 p-3 text-xs bg-primary/5 space-y-1 text-left">
                <p className="font-semibold text-primary">Development Mode Token:</p>
                <Link
                  to={`/reset-password?token=${devToken}`}
                  className="text-foreground hover:underline break-all block"
                  search={{ token: devToken }}
                >
                  http://localhost:5173/reset-password?token={devToken}
                </Link>
              </div>
            )}

            <div className="pt-4 space-y-3">
              <Link to="/login">
                <Button className="w-full">Back to sign in</Button>
              </Link>
              <button
                type="button"
                onClick={() => setSuccess(false)}
                className="min-h-11 text-sm text-muted-foreground hover:text-foreground hover:underline"
              >
                Request another link
              </button>
            </div>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}
