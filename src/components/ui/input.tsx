import { type InputHTMLAttributes, type LabelHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "h-[52px] w-full rounded-(--radius-sm) border-2 border-line-strong bg-surface-raised px-(--space-4) text-base text-ink placeholder:text-ink-faint outline-none transition-shadow duration-(--duration-fast)",
        "focus:border-brand focus:shadow-[0_0_0_3px_#1173ae]",
        "disabled:opacity-(--opacity-disabled) disabled:cursor-not-allowed",
        className
      )}
      {...props}
    />
  )
);
Input.displayName = "Input";

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        "w-full rounded-(--radius-sm) border-2 border-line-strong bg-surface-raised px-(--space-4) py-(--space-2) text-base text-ink placeholder:text-ink-faint outline-none transition-shadow duration-(--duration-fast)",
        "focus:border-brand focus:shadow-[0_0_0_3px_#1173ae]",
        "disabled:opacity-(--opacity-disabled) disabled:cursor-not-allowed",
        className
      )}
      {...props}
    />
  )
);
Textarea.displayName = "Textarea";

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        "h-[52px] w-full rounded-(--radius-sm) border-2 border-line-strong bg-surface-raised px-(--space-4) text-base text-ink outline-none transition-shadow duration-(--duration-fast)",
        "focus:border-brand focus:shadow-[0_0_0_3px_#1173ae]",
        "disabled:opacity-(--opacity-disabled) disabled:cursor-not-allowed",
        className
      )}
      {...props}
    />
  )
);
Select.displayName = "Select";

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        "block text-[15px] leading-[22px] font-medium text-ink mb-(--space-2)",
        className
      )}
      {...props}
    />
  );
}
