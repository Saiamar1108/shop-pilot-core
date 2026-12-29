import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";

/** A dialog on wide screens and a sheet on phones. */
export function Popup({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const isPhone = useIsMobile();
  if (isPhone) {
    return (
      <Drawer open onOpenChange={(open) => !open && onClose()} shouldScaleBackground={false}>
        <DrawerContent className="max-h-[92dvh] rounded-t-2xl" aria-describedby={undefined}>
          <DrawerTitle className="px-4 pt-4 text-lg font-semibold">{title}</DrawerTitle>
          <div className="overflow-y-auto px-4 pb-8 pt-3">{children}</div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[88dvh] overflow-y-auto sm:max-w-lg"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle className="text-left text-lg">{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
