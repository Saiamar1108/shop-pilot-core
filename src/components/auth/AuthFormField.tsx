import { forwardRef, type ComponentProps } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type AuthFormFieldProps = ComponentProps<"input"> & {
  label: string;
  error?: string;
  hint?: string;
};

export const AuthFormField = forwardRef<HTMLInputElement, AuthFormFieldProps>(
  ({ label, error, hint, className, id, ...props }, ref) => {
    const fieldId = id || props.name;

    return (
      <div className="space-y-2">
        <Label htmlFor={fieldId} className="text-sm font-medium text-foreground">
          {label}
        </Label>
        <input
          ref={ref}
          id={fieldId}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? `${fieldId}-help` : undefined}
          className={cn(
            "flex h-11 w-full rounded-md border bg-card px-3.5 text-base",
            "placeholder:text-muted-foreground",
            error
              ? "border-destructive"
              : "border-input",
            className,
          )}
          {...props}
        />
        {error ? (
          <p id={`${fieldId}-help`} className="text-sm text-destructive">{error}</p>
        ) : hint ? (
          <p id={`${fieldId}-help`} className="text-sm text-muted-foreground">{hint}</p>
        ) : null}
      </div>
    );
  },
);

AuthFormField.displayName = "AuthFormField";
