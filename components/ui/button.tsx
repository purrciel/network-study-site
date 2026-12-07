import type { ComponentProps } from "react"
import { Slot } from "@radix-ui/react-slot"
import { cn } from "../../lib/utils"

export function Button({ className, variant = "default", asChild, ...props }:
  ComponentProps<"button"> & { variant?: "default" | "outline" | "ghost"; asChild?: boolean }) {
  const Component = asChild ? Slot : "button"
  return <Component data-slot="button" className={cn("button", `button-${variant}`, className)} {...props} />
}
