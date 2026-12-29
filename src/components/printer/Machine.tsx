import type { ReactNode, Ref } from "react";

/**
 * The body every main screen is built on: paper hanging from the slot, and under it
 * (beside it on wider screens) the panel with the keys, always within thumb reach.
 */
export function Machine({
  paper,
  panel,
  paperRef,
}: {
  paper: ReactNode;
  panel: ReactNode;
  paperRef?: Ref<HTMLDivElement>;
}) {
  return (
    <div className="flex h-full flex-col md:grid md:grid-cols-[minmax(0,36rem)_minmax(0,28rem)] md:justify-center md:gap-12 md:px-6">
      <div className="relative min-h-0 flex-1 md:order-2 md:h-full">
        <div
          aria-hidden
          className="absolute inset-x-3 top-1 z-0 mx-auto h-4 max-w-[24rem] rounded-full bg-panel shadow-[inset_0_3px_4px_#000] md:max-w-[27rem]"
        />
        <div
          ref={paperRef}
          className="absolute inset-x-0 bottom-0 top-3 overflow-y-auto overflow-x-hidden px-5 pb-6"
        >
          {paper}
        </div>
      </div>

      <div className="z-10 shrink-0 bg-background px-4 pb-3 pt-2 md:order-1 md:flex md:flex-col md:justify-center md:px-0 md:pb-16">
        {panel}
      </div>
    </div>
  );
}
