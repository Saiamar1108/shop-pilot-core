import { useNavigate, useRouterState } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Joyride, STATUS, type EventData, type Step, type TooltipRenderProps } from "react-joyride";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";

const DONE_KEY = "sp_onboarding_completed";

const steps: Array<Step & { desktopOnly?: boolean }> = [
  {
    target: "#tour-revenue-card",
    title: "Today's takings",
    content: "What you have collected today, and how the last seven days went.",
    placement: "bottom",
  },
  {
    target: "#tour-new-invoice",
    title: "Make an invoice",
    content: "Pick a customer, add products, and stock goes down by itself.",
    placement: "bottom",
  },
  {
    target: "#tour-nav-inventory",
    title: "Your products",
    content: "Add what you sell here, with its cost price so your profit is right.",
    placement: "right",
    desktopOnly: true,
  },
  {
    target: "#tour-nav-settings",
    title: "Your shop's details",
    content: "Add your GST number and UPI ID so they appear on every invoice.",
    placement: "right",
    desktopOnly: true,
  },
];

function TourTooltip({
  index,
  step,
  size,
  backProps,
  primaryProps,
  skipProps,
  tooltipProps,
}: TooltipRenderProps) {
  return (
    <div
      {...tooltipProps}
      className="w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-popover p-4 text-popover-foreground shadow-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold leading-tight">{step.title}</h2>
        <Button {...skipProps} variant="ghost" size="icon" className="-mr-2 -mt-2" aria-label="End tour">
          <X />
        </Button>
      </div>
      <p className="mt-1 text-muted-foreground">{step.content}</p>
      <div className="mt-4 flex items-center justify-between">
        <span className="text-sm text-muted-foreground">
          {index + 1} of {size}
        </span>
        <div className="flex gap-2">
          {index > 0 && (
            <Button {...backProps} variant="ghost" size="sm">
              Back
            </Button>
          )}
          <Button {...primaryProps} size="sm">
            {index === size - 1 ? "Done" : "Next"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function OnboardingFlow() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { isAuthenticated, user } = useAuth();
  const [stage, setStage] = useState<"none" | "welcome" | "tour">("none");

  // The tour points at things on the Overview page, so it only starts there.
  useEffect(() => {
    const show =
      isAuthenticated && pathname === "/dashboard" && localStorage.getItem(DONE_KEY) !== "true";
    setStage(show ? "welcome" : "none");
  }, [isAuthenticated, pathname]);

  // On phones the side menu is hidden, so its steps would point at nothing.
  const visibleSteps = useMemo(
    () => (stage === "tour" ? steps.filter((s) => !s.desktopOnly || window.innerWidth >= 1024) : []),
    [stage],
  );

  const finish = () => {
    localStorage.setItem(DONE_KEY, "true");
    setStage("none");
  };

  if (stage === "tour") {
    return (
      <Joyride
        run
        continuous
        steps={visibleSteps}
        tooltipComponent={TourTooltip}
        onEvent={({ status }: EventData) => {
          if (status === STATUS.FINISHED || status === STATUS.SKIPPED) finish();
        }}
        options={{
          skipBeacon: true,
          overlayClickAction: false,
          closeButtonAction: "skip",
          arrowColor: "var(--color-popover)",
          overlayColor: "rgb(16 19 31 / 0.5)",
          spotlightRadius: 8,
          scrollOffset: 90,
          zIndex: 100,
        }}
      />
    );
  }

  return (
    <Dialog open={stage === "welcome"} onOpenChange={(open) => !open && finish()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-2xl">
            Welcome{user?.name ? `, ${user.name.split(" ")[0]}` : ""}
          </DialogTitle>
          <DialogDescription className="text-base">
            {user?.email === "demo@shoppilot.ai"
              ? "This is a sample grocery shop. Change anything you like to see how it works."
              : "We added a few sample products to your shop, so you can make an invoice right away."}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <Button className="flex-1" onClick={() => setStage("tour")}>
            Show me around
          </Button>
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => {
              finish();
              void navigate({ to: "/billing" });
            }}
          >
            Make an invoice
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
