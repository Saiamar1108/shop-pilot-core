import { Skeleton } from "@/components/ui/skeleton";

/** What a slow phone shows while the app itself is still arriving. */
export function OpeningScreen() {
  return (
    <div role="status" className="mx-auto min-h-dvh w-full max-w-3xl bg-background px-4 pt-5">
      <p className="text-lg font-semibold">Opening your shop…</p>
      <div aria-hidden className="mt-6 space-y-3">
        <Skeleton className="h-36" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
    </div>
  );
}
