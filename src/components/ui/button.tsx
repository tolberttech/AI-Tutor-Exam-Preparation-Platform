import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:pointer-events-none disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        outline: "border border-input bg-card hover:bg-accent",
        secondary: "bg-accent text-accent-foreground hover:bg-accent/70",
        ghost: "hover:bg-accent",
        danger: "border border-redpen/50 bg-card text-redpen hover:bg-redpen-soft",
      },
      // 44px minimum height: comfortable for thumbs
      size: { default: "min-h-11 px-4 py-2 text-[0.95rem]", sm: "min-h-9 px-3 py-1.5 text-sm", icon: "size-11" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);
export type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };
export function Button({ className, variant, size, asChild, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
