import { Check, Eye, EyeOff } from "lucide-react";
import { useState, type FormEvent } from "react";
import { SaveButton, Saved, Section, selectStyle, useSave } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { setAccessToken } from "@/lib/auth-store";
import { isStrong, PASSWORD_RULES } from "@/lib/password";
import { cn } from "@/lib/utils";

const PIN = /^\d{4}$/;

function PinField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (pin: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))}
        className="h-11 w-32 text-center text-lg tracking-[0.4em] md:text-lg"
      />
    </div>
  );
}

/** A four-digit lock for a phone or computer that is left on the counter. */
export function LockSection() {
  const { user, updateUserFields } = useAuth();
  const on = Boolean(user?.dashboardLockEnabled);
  const [step, setStep] = useState<"rest" | "set" | "off">("rest");
  const [pins, setPins] = useState({ old: "", first: "", second: "" });
  // A PIN may have been set on another device without this one knowing.
  const [hasOld, setHasOld] = useState(false);
  const askOld = on || hasOld;
  const { state, problem, setProblem, save } = useSave();

  const close = () => {
    setStep("rest");
    setPins({ old: "", first: "", second: "" });
    setProblem(null);
  };

  const setPin = (event: FormEvent) => {
    event.preventDefault();
    if (askOld && !PIN.test(pins.old)) return setProblem("Enter your current 4-digit PIN.");
    if (!PIN.test(pins.first)) return setProblem("Choose a PIN with 4 digits.");
    if (pins.first !== pins.second) return setProblem("The two PINs are not the same.");
    void save(async () => {
      const response = await api
        .post("/auth/lock/setup", {
          pin: pins.first,
          confirmPin: pins.second,
          oldPin: askOld ? pins.old : undefined,
        })
        .catch((error) => {
          if (/old PIN is required/i.test(error.response?.data?.message ?? "")) {
            setHasOld(true);
            throw new Error("You already set a PIN on another device. Enter it as well.");
          }
          throw error;
        });
      // Whoever sets the PIN is already here, so do not lock them out at once.
      localStorage.setItem("sp_dashboard_unlocked", "true");
      localStorage.setItem("sp_last_activity", String(Date.now()));
      updateUserFields({ ...response.data.data, dashboardLockEnabled: true });
    }, "The PIN was not saved. Try again.").then((done) => done && close());
  };

  const turnOff = (event: FormEvent) => {
    event.preventDefault();
    if (!PIN.test(pins.old)) return setProblem("Enter your current 4-digit PIN.");
    void save(async () => {
      const response = await api.post("/auth/lock/remove", { pin: pins.old });
      updateUserFields({ ...response.data.data, dashboardLockEnabled: false });
    }, "The lock is still on. Try again.").then((done) => done && close());
  };

  return (
    <Section
      title="PIN lock"
      about={
        on
          ? "On. This shop asks for your PIN when it locks."
          : "Off. Turn it on if this phone or computer stays on the counter."
      }
    >
      {step === "rest" && (
        <div className="space-y-5">
          {on && (
            <div className="max-w-xs space-y-1.5">
              <Label htmlFor="lock-after">Lock by itself</Label>
              <select
                id="lock-after"
                className={selectStyle}
                value={user?.autoLockTimeout ?? "never"}
                onChange={(event) => {
                  const autoLockTimeout = event.target.value;
                  void save(async () => {
                    const response = await api.put("/auth/lock/settings", {
                      dashboardLockEnabled: true,
                      autoLockTimeout,
                    });
                    updateUserFields(response.data.data);
                  });
                }}
              >
                <option value="5">After 5 minutes without use</option>
                <option value="10">After 10 minutes without use</option>
                <option value="15">After 15 minutes without use</option>
                <option value="30">After 30 minutes without use</option>
                <option value="immediately">Only after signing in</option>
                <option value="never">Only when I lock it</option>
              </select>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={on ? "outline" : "default"}
              className="h-11"
              onClick={() => setStep("set")}
            >
              {on ? "Change PIN" : "Turn on"}
            </Button>
            {on && (
              <Button variant="ghost" className="h-11" onClick={() => setStep("off")}>
                Turn off
              </Button>
            )}
            <Saved show={state === "saved"} />
          </div>
          {problem && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {problem}
            </p>
          )}
        </div>
      )}

      {step !== "rest" && (
        <form onSubmit={step === "set" ? setPin : turnOff} className="space-y-4">
          <div className="flex flex-wrap gap-4">
            {askOld && (
              <PinField
                id="pin-old"
                label="Current PIN"
                value={pins.old}
                onChange={(old) => setPins((current) => ({ ...current, old }))}
              />
            )}
            {step === "set" && (
              <>
                <PinField
                  id="pin-first"
                  label="New PIN"
                  value={pins.first}
                  onChange={(first) => setPins((current) => ({ ...current, first }))}
                />
                <PinField
                  id="pin-second"
                  label="New PIN again"
                  value={pins.second}
                  onChange={(second) => setPins((current) => ({ ...current, second }))}
                />
              </>
            )}
          </div>
          {step === "set" && (
            <p className="text-sm text-muted-foreground">
              If you forget it, your account password can set a new one.
            </p>
          )}
          <div className="flex flex-wrap items-start gap-2">
            <SaveButton
              state={state}
              problem={problem}
              changed
              label={step === "off" ? "Turn off the lock" : "Save PIN"}
            />
            <Button type="button" variant="ghost" className="h-11" onClick={close}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Section>
  );
}

export function PasswordSection({
  hasPassword,
  onSaved,
}: {
  hasPassword: boolean;
  onSaved: () => void;
}) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [shown, setShown] = useState(false);
  const { state, problem, setProblem, save } = useSave();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isStrong(next)) return setProblem("The new password still needs what is listed above.");
    void save(async () => {
      const response = await api.post("/auth/change-password", {
        currentPassword: hasPassword ? current : undefined,
        newPassword: next,
      });
      if (response.data?.accessToken) setAccessToken(response.data.accessToken);
    }, "The password was not changed. Try again.").then((done) => {
      if (!done) return;
      setCurrent("");
      setNext("");
      onSaved();
    });
  };

  return (
    <Section title={hasPassword ? "Password" : "Set a password"}>
      <form onSubmit={submit} className="max-w-md space-y-4">
        {hasPassword && (
          <div className="space-y-1.5">
            <Label htmlFor="password-now">Password now</Label>
            <Input
              id="password-now"
              type={shown ? "text" : "password"}
              autoComplete="current-password"
              className="h-11"
              value={current}
              onChange={(event) => setCurrent(event.target.value)}
              required
            />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="password-new">New password</Label>
          <div className="relative">
            <Input
              id="password-new"
              type={shown ? "text" : "password"}
              autoComplete="new-password"
              className="h-11 pr-12"
              value={next}
              onChange={(event) => setNext(event.target.value)}
              aria-describedby="password-rules"
              required
            />
            <button
              type="button"
              aria-label={shown ? "Hide passwords" : "Show passwords"}
              onClick={() => setShown((value) => !value)}
              className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground hover:text-foreground"
            >
              {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <ul id="password-rules" className="grid gap-1.5 text-sm sm:grid-cols-2">
          {PASSWORD_RULES.map((rule) => {
            const met = rule.met(next);
            return (
              <li
                key={rule.label}
                className={cn(
                  "flex items-center gap-2 transition-colors",
                  met ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid h-4 w-4 shrink-0 place-items-center rounded-full border transition-[background-color,transform] duration-150",
                    met
                      ? "scale-110 border-foreground bg-foreground text-background"
                      : "border-input",
                  )}
                >
                  {met && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
                {rule.label}
                {met && <span className="sr-only">, done</span>}
              </li>
            );
          })}
        </ul>
        <SaveButton
          state={state}
          problem={problem}
          changed={next.length > 0 && (!hasPassword || current.length > 0)}
          label={hasPassword ? "Change password" : "Set password"}
        />
      </form>
    </Section>
  );
}
