"use client";

import { useState, useEffect } from "react";
import { Clock } from "lucide-react";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalTitle,
  ModalDescription,
  ModalFooter,
} from "@/components/ui/modal";

const COUNTDOWN_SECONDS = 60;

export function IdleWarningModal() {
  const { showIdleWarning, dismissIdleWarning, logout } = useAuth();
  const [seconds, setSeconds] = useState(COUNTDOWN_SECONDS);

  useEffect(() => {
    if (!showIdleWarning) {
      setSeconds(COUNTDOWN_SECONDS);
      return;
    }

    const interval = setInterval(() => {
      setSeconds((s) => {
        if (s <= 1) {
          clearInterval(interval);
          return 0;
        }
        return s - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [showIdleWarning]);

  return (
    <Modal open={showIdleWarning} onOpenChange={() => {}}>
      <ModalContent
        className="max-w-sm"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <ModalHeader>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30">
            <Clock className="h-6 w-6 text-amber-600 dark:text-amber-400" />
          </div>
          <ModalTitle className="text-center">Session Expiring</ModalTitle>
          <ModalDescription className="text-center">
            You&apos;ve been inactive. Your session will expire for security.
          </ModalDescription>
        </ModalHeader>

        <div className="py-4 text-center">
          <p className="font-heading text-4xl font-bold tabular-nums text-[hsl(var(--foreground))]">
            0:{seconds.toString().padStart(2, "0")}
          </p>
        </div>

        <ModalFooter className="flex-col gap-2 sm:flex-row">
          <Button
            variant="primary"
            onClick={() => void dismissIdleWarning()}
            className="w-full sm:w-auto"
          >
            Stay Logged In
          </Button>
          <Button
            variant="outline"
            onClick={() => void logout()}
            className="w-full sm:w-auto"
          >
            Log Out
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
