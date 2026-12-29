import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Delete, Loader2, Eye, EyeOff } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { requireAuth } from "@/lib/auth-guard";

export const Route = createFileRoute("/shopilot-lock")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  head: () => ({ meta: [{ title: "Dashboard Locked — ShopPilot AI" }] }),
  component: ShopPilotLockPage,
});

function ShopPilotLockPage() {
  const { unlockDashboard, logout, user, shop, refresh, loading: checking } = useAuth();
  const navigate = useNavigate();
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [wrong, setWrong] = useState(0); // counts wrong tries, to shake once for each

  const [showRecovery, setShowRecovery] = useState(false);
  const [recoveryStep, setRecoveryStep] = useState(1);
  const [recoveryPassword, setRecoveryPassword] = useState("");
  const [showRecoveryPassword, setShowRecoveryPassword] = useState(false);
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryCooldown, setRecoveryCooldown] = useState(0);
  const [recoveryToken, setRecoveryToken] = useState("");

  const [newPin, setNewPin] = useState("");
  const [confirmNewPin, setConfirmNewPin] = useState("");
  const [showNewPin, setShowNewPin] = useState(false);
  const [showConfirmNewPin, setShowConfirmNewPin] = useState(false);

  useEffect(() => {
    if (recoveryCooldown <= 0) return;
    const timer = setInterval(() => {
      setRecoveryCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [recoveryCooldown]);

  const handleOpenRecovery = () => {
    setShowRecovery(true);
    setRecoveryStep(1);
    setRecoveryPassword("");
    setNewPin("");
    setConfirmNewPin("");
    setRecoveryToken("");
  };

  const handleCloseRecovery = () => {
    setShowRecovery(false);
  };

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryLoading(true);
    try {
      const res = await api.post("/auth/lock/recover/verify", {
        password: recoveryPassword,
      });
      if (res.data?.success) {
        setRecoveryToken(res.data.recoveryToken);
        setRecoveryStep(2);
        toast.success("Identity verified successfully.");
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || "Incorrect password. Please try again.";
      toast.error(msg);
      setRecoveryPassword("");
      if (msg.includes("30 seconds") || msg.toLowerCase().includes("attempts")) {
        setRecoveryCooldown(30);
      }
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin.length !== 4) {
      toast.error("PIN must be exactly 4 digits.");
      return;
    }
    if (newPin !== confirmNewPin) {
      toast.error("PINs do not match.");
      return;
    }

    setRecoveryLoading(true);
    try {
      const res = await api.post("/auth/lock/recover/reset", {
        pin: newPin,
        confirmPin: confirmNewPin,
        recoveryToken,
      });
      if (res.data?.success) {
        setRecoveryStep(3);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to reset PIN.");
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleContinueUnlock = async () => {
    localStorage.setItem("sp_dashboard_unlocked", "true");
    localStorage.setItem("sp_last_activity", Date.now().toString());
    await refresh();
    const startPage = localStorage.getItem("sp_start_page") || "/dashboard";
    void navigate({ to: startPage as any });
  };

  useEffect(() => {
    if (checking) return; // a refresh is still finding out who is here
    if (!user) {
      void navigate({ to: "/login" as any });
    } else if (!user.dashboardLockEnabled) {
      void navigate({ to: "/dashboard" as any });
    }
  }, [checking, user, navigate]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleUnlock = async () => {
    if (pin.length !== 4) {
      toast.error("Please enter exactly 4 digits.");
      return;
    }
    setLoading(true);
    try {
      await unlockDashboard(pin);
    } catch (err: any) {
      const msg = err.message || "Incorrect PIN";
      setProblem(msg);
      setWrong((count) => count + 1);
      setPin("");
      // "4 attempts remaining" is a warning. Only being told to wait is a wait.
      const wait = /(\d+) seconds/.exec(msg);
      if (wait) setCooldown(Number(wait[1]));
    } finally {
      setLoading(false);
    }
  };

  const handleNumClick = (num: number) => {
    if (cooldown > 0 || loading) return;
    if (pin.length < 4) {
      const newPin = pin + num;
      setPin(newPin);
    }
  };

  const handleBackspace = () => {
    if (cooldown > 0 || loading) return;
    setPin((prev) => prev.slice(0, -1));
  };

  useEffect(() => {
    if (pin.length > 0) setProblem(null);
    if (pin.length === 4) {
      void handleUnlock();
    }
  }, [pin]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Digits typed into the password box are not a try at the PIN.
      if (cooldown > 0 || loading || showRecovery) return;
      if (e.key >= "0" && e.key <= "9") {
        if (pin.length < 4) {
          setPin((prev) => prev + e.key);
        }
      } else if (e.key === "Backspace") {
        setPin((prev) => prev.slice(0, -1));
      } else if (e.key === "Escape") {
        setPin("");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pin, cooldown, loading, showRecovery]);

  const handleLogoutClick = () => {
    void logout().then(() => navigate({ to: "/login" as any }));
  };

  const key =
    "grid h-16 place-items-center rounded-xl text-2xl font-medium transition-[background-color,transform] duration-100 active:scale-95 disabled:opacity-40";
  const waiting = cooldown > 0 || loading;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background">
      <main className="mx-auto flex min-h-full w-full max-w-xs flex-col justify-center px-4 py-8 text-center">
        <h1 className="text-xl font-semibold">Enter your PIN</h1>
        <p className="mt-1 text-sm text-muted-foreground">{shop?.name ?? "This shop"} is locked.</p>

        <motion.div
          key={wrong}
          animate={wrong > 0 ? { x: [0, -10, 9, -6, 4, 0] } : { x: 0 }}
          transition={{ duration: 0.32 }}
          role="img"
          aria-label={`${pin.length} of 4 digits entered`}
          className="mt-8 flex justify-center gap-5"
        >
          {[0, 1, 2, 3].map((index) => (
            <span
              key={index}
              className={cn(
                "h-4 w-4 rounded-full border-2 border-foreground transition-[background-color,transform] duration-100",
                pin.length > index && "scale-110 bg-foreground",
              )}
            />
          ))}
        </motion.div>
        <p
          role="status"
          className={cn(
            "mt-4 min-h-10 text-sm",
            cooldown > 0 || problem ? "font-medium text-destructive" : "text-muted-foreground",
          )}
        >
          {cooldown > 0
            ? `Too many wrong tries. Wait ${cooldown} seconds.`
            : loading
              ? "Checking…"
              : problem}
        </p>

        <div className="mt-2 grid grid-cols-3 gap-2">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              type="button"
              disabled={waiting}
              onClick={() => handleNumClick(num)}
              className={cn(key, "bg-secondary hover:bg-accent")}
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            disabled={waiting}
            onClick={handleOpenRecovery}
            className={cn(key, "text-sm font-normal")}
          >
            Forgot it?
          </button>
          <button
            type="button"
            disabled={waiting}
            onClick={() => handleNumClick(0)}
            className={cn(key, "bg-secondary hover:bg-accent")}
          >
            0
          </button>
          <button
            type="button"
            disabled={waiting || pin.length === 0}
            onClick={handleBackspace}
            aria-label="Delete the last digit"
            className={key}
          >
            <Delete className="h-6 w-6" aria-hidden />
          </button>
        </div>
        <Button
          variant="ghost"
          className="mx-auto mt-6 h-11 font-normal text-muted-foreground"
          onClick={handleLogoutClick}
        >
          Log out instead
        </Button>
      </main>

      {/* PIN Recovery Modal */}
      {showRecovery && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 animate-in fade-in duration-200">
          <div className="w-full max-w-md p-6 bg-card border border-border/50 rounded-2xl shadow-xl space-y-6 animate-in zoom-in-95 duration-200 text-left">
            {recoveryStep === 1 && (
              <form onSubmit={handleVerifyPassword} className="space-y-4">
                <div className="space-y-2">
                  <h3 className="text-xl font-bold text-foreground">Verify Your Identity</h3>
                  <p className="text-xs text-muted-foreground">
                    To protect your business data, please verify your account password before
                    resetting your ShopPilot PIN.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Account Password</label>
                  <div className="relative">
                    <input
                      type={showRecoveryPassword ? "text" : "password"}
                      value={recoveryPassword}
                      onChange={(e) => setRecoveryPassword(e.target.value)}
                      required
                      disabled={recoveryCooldown > 0 || recoveryLoading}
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm transition-colors pr-10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      placeholder="Enter account password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRecoveryPassword(!showRecoveryPassword)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {showRecoveryPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {recoveryCooldown > 0 ? (
                  <p className="text-xs font-semibold text-destructive">
                    Verification disabled. Try again in {recoveryCooldown}s.
                  </p>
                ) : recoveryLoading ? (
                  <div className="flex items-center gap-2 text-xs text-primary">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Verifying Password...
                  </div>
                ) : null}

                <div className="flex justify-end gap-3 pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleCloseRecovery}
                    disabled={recoveryLoading}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={recoveryLoading || recoveryCooldown > 0 || !recoveryPassword}
                  >
                    Verify Password
                  </Button>
                </div>
              </form>
            )}

            {recoveryStep === 2 && (
              <form onSubmit={handleResetPin} className="space-y-4">
                <div className="space-y-2">
                  <h3 className="text-xl font-bold text-foreground">Create New ShopPilot PIN</h3>
                  <p className="text-xs text-muted-foreground">
                    Define a new secure 4-digit PIN for your business dashboard.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">New 4-digit PIN</label>
                    <div className="relative">
                      <input
                        type={showNewPin ? "text" : "password"}
                        maxLength={4}
                        value={newPin}
                        onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
                        required
                        disabled={recoveryLoading}
                        className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm transition-colors pr-10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        placeholder="••••"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPin(!showNewPin)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {showNewPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Confirm New PIN</label>
                    <div className="relative">
                      <input
                        type={showConfirmNewPin ? "text" : "password"}
                        maxLength={4}
                        value={confirmNewPin}
                        onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, ""))}
                        required
                        disabled={recoveryLoading}
                        className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm transition-colors pr-10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        placeholder="••••"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmNewPin(!showConfirmNewPin)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {showConfirmNewPin ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {newPin && (
                  <div className="text-xs space-y-1 p-2 rounded bg-secondary/30 border border-border/40 text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <span>{newPin.length === 4 ? "✓" : "○"}</span>
                      <span>Exactly 4 digits</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span>{newPin && newPin === confirmNewPin ? "✓" : "○"}</span>
                      <span>PINs match</span>
                    </div>
                  </div>
                )}

                {recoveryLoading && (
                  <div className="flex items-center gap-2 text-xs text-primary">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving PIN...
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleCloseRecovery}
                    disabled={recoveryLoading}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={recoveryLoading || newPin.length !== 4 || newPin !== confirmNewPin}
                  >
                    Reset PIN
                  </Button>
                </div>
              </form>
            )}

            {recoveryStep === 3 && (
              <div className="space-y-6 text-center py-4">
                <div className="mx-auto h-12 w-12 rounded-full bg-accent-brand/10 text-accent-brand flex items-center justify-center">
                  <span className="text-xl">✅</span>
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-display font-bold text-foreground">
                    ShopPilot PIN Reset Successfully
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Your dashboard has been secured with your new PIN.
                  </p>
                </div>
                <div className="pt-2">
                  <Button onClick={handleContinueUnlock} className="w-full animate-pulse">
                    Continue
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
