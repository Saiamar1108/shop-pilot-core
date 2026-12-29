/** What a slow phone shows while the app itself is still arriving. */
export function OpeningScreen() {
  return (
    <div
      role="status"
      className="mx-auto flex min-h-dvh max-w-[25rem] flex-col bg-background px-3 pt-16"
    >
      <div aria-hidden className="h-4 rounded-full bg-panel shadow-[inset_0_3px_4px_#000]" />
      <div className="-mt-2 mx-3">
        <div className="bg-paper px-4 pb-6 pt-7 text-xl font-bold text-paper-ink">
          Opening your shop…
        </div>
        <div aria-hidden className="torn-edge" />
      </div>
    </div>
  );
}
