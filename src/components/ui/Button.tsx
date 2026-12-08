import type { ButtonHTMLAttributes, Ref } from "react";

type Variant = "primary" | "quiet" | "danger";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-paper-raised hover:bg-accent/90",
  quiet: "bg-transparent text-ink hover:bg-ink/5",
  danger: "bg-danger text-paper-raised hover:bg-danger/90",
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  ref?: Ref<HTMLButtonElement>;
};

export function Button({ variant = "primary", className = "", type = "button", ref, ...props }: Props) {
  return (
    <button
      ref={ref}
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
