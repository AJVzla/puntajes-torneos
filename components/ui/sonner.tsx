"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="dark"
      position="top-center"
      toastOptions={{
        classNames: {
          toast: "!bg-surface-raised !border-border !text-foreground",
          description: "!text-muted",
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
