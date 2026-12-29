import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AuthSubmitButton({
  loading,
  children,
}: {
  loading: boolean;
  children: React.ReactNode;
}) {
  // Until React is running, a click would submit the form the browser's own way
  // and reload the page. Staying disabled also stops the Enter key doing that.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  return (
    <Button
      type="submit"
      disabled={loading || !ready}
      className="h-11 w-full text-base"
    >
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          Please wait…
        </>
      ) : (
        children
      )}
    </Button>
  );
}
