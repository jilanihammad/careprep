"use client";

import type { ReactNode } from "react";
import { ToastProvider as RadixToastProvider, ToastViewport } from "@/components/ui/toast";

export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <RadixToastProvider>
      {children}
      <ToastViewport />
    </RadixToastProvider>
  );
}
