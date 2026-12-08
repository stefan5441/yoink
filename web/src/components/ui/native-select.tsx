import * as React from "react"
import { ChevronDownIcon } from "lucide-react"
import { cn } from "cn"
import { fieldClass } from "./field-styles"

/** A native <select>, styled like the inputs. Native on purpose: phones show their own picker. */
function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <div className="relative">
      <select
        data-slot="native-select"
        className={cn(fieldClass, "h-11 appearance-none pr-9 md:h-9", className)}
        {...props}
      />
      <ChevronDownIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  )
}

export { NativeSelect }
