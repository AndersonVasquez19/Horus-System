import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

/*
 * Etiqueta de estado: fondo tintado, texto y borde del mismo tono (tokens de `styles/panel.css`). Las variantes de tono
 * coinciden con `Tono` de `lib/panel/estados.ts`; el texto ≥ 5,9:1 sobre su fondo en todas.
 */
const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-full border px-2 py-0.5 text-xs leading-4 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground [a&]:hover:bg-primary-hover",
        secondary: "border-transparent bg-primary-soft text-primary",
        outline: "border-border-strong bg-card text-foreground [a&]:hover:bg-accent",
        exito: "border-success-border bg-success-bg text-success-fg",
        aviso: "border-warning-border bg-warning-bg text-warning-fg",
        peligro: "border-danger-border bg-danger-bg text-danger-fg",
        info: "border-info-border bg-info-bg text-info-fg",
        progreso: "border-progress-border bg-progress-bg text-progress-fg",
        neutro: "border-neutral-border bg-neutral-bg text-neutral-fg",
      },
    },
    defaultVariants: {
      variant: "neutro",
    },
  }
)

function Badge({
  className,
  variant = "neutro",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
