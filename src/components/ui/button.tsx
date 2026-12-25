import { type ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "outline";
type Size = "sm" | "md" | "lg" | "icon";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

const variantClasses: Record<Variant, string> = {
  primary: "bg-brand text-on-brand hover:bg-brand-hover",
  secondary: "bg-brand-soft text-brand hover:brightness-95",
  danger: "bg-danger text-on-danger hover:brightness-95",
  outline: "bg-transparent text-brand shadow-[inset_0_0_0_2px_var(--c)] hover:bg-brand-soft",
  ghost: "bg-transparent text-ink hover:bg-brand-soft",
};

const sizeClasses: Record<Size, string> = {
  sm: "min-h-10 px-4 text-[14px] gap-1.5",
  md: "min-h-12 px-5 text-[15px] gap-2",
  lg: "min-h-[54px] px-7 text-[17px] gap-2",
  icon: "h-12 w-12",
};

// نفس شكل الزر لعناصر ليست <button> (مثل روابط Link) حتى لا يُلف رابط حول زر
export function buttonClasses(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(
    "inline-flex items-center justify-center rounded-full font-bold active:scale-[0.97] transition-all duration-(--duration-fast) ease-(--ease-standard) select-none",
    variantClasses[variant],
    sizeClasses[size],
    className
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center rounded-full font-bold active:scale-[0.97] transition-all duration-(--duration-fast) ease-(--ease-standard) disabled:opacity-(--opacity-disabled) disabled:pointer-events-none select-none",
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
