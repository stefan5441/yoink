import * as React from "react"
import { cn } from "cn"
import { fieldClass } from "./field-styles"

function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input data-slot="input" className={cn(fieldClass, "h-11 md:h-9", className)} {...props} />
}

export { Input }
