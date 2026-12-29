import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";

/** Details of the chosen row: beside the list on wide screens, a sheet on phones. */
export function SidePanel({
  isPhone,
  label,
  id,
  onClose,
  children,
}: {
  isPhone: boolean;
  label: string;
  /** What is showing, or nothing. */
  id: string | undefined;
  onClose: () => void;
  children: ReactNode;
}) {
  if (isPhone) {
    return (
      <Drawer
        open={Boolean(id)}
        onOpenChange={(open) => !open && onClose()}
        shouldScaleBackground={false}
      >
        <DrawerContent className="max-h-[92dvh] rounded-t-2xl" aria-describedby={undefined}>
          <DrawerTitle className="sr-only">{label}</DrawerTitle>
          <div className="overflow-y-auto px-4 pb-8 pt-4">{children}</div>
        </DrawerContent>
      </Drawer>
    );
  }
  if (!id) return null;
  return (
    <aside
      aria-label={label}
      className="glass-card sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-xl p-5"
    >
      <motion.div
        key={id}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16, ease: "easeOut" }}
      >
        {children}
      </motion.div>
    </aside>
  );
}
