"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/auth-provider";
import { ErrorBoundary } from "@/components/error-boundary";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalTitle,
  ModalDescription,
  ModalFooter,
  ModalClose,
} from "@/components/ui/modal";
import { PatientList } from "../components/PatientList";
import { PatientSearch } from "../components/PatientSearch";
import { usePatients } from "../hooks/usePatients";
import { usePatientSearch } from "../hooks/usePatientSearch";
import { ComplaintSelector } from "@/features/checklist/components/ComplaintSelector";
import { useCreateSession } from "@/features/checklist/hooks/useCreateSession";

export function PatientRosterContainer() {
  const { user } = useAuth();
  const router = useRouter();
  const { data: patients, isLoading, error } = usePatients(user?.fid);
  const { query, setQuery, filtered } = usePatientSearch(patients);
  const createSession = useCreateSession();

  // Start Prep modal state
  const [startPrepPatientId, setStartPrepPatientId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [chiefComplaint, setChiefComplaint] = useState("");
  const [mode, setMode] = useState<"RAPID" | "FULL">("RAPID");

  const handleContinuePrep = (sessionId: string) => {
    const patient = filtered.find((p) => p.activeSessionId === sessionId);
    if (patient) {
      router.push(`/patients/${patient.id}`);
    } else {
      router.push(`/sessions/${sessionId}`);
    }
  };

  const handleStartPrep = (patientId: string) => {
    setStartPrepPatientId(patientId);
    setSelectedCategoryId(null);
    setChiefComplaint("");
    setMode("RAPID");
  };

  const handleSubmitPrep = () => {
    if (!startPrepPatientId || !selectedCategoryId) return;
    createSession.mutate({
      patientId: startPrepPatientId,
      chiefComplaintText: chiefComplaint || "General assessment",
      mode,
      complaintCategoryId: selectedCategoryId,
    });
  };

  const handleCloseModal = () => {
    if (!createSession.isPending) {
      setStartPrepPatientId(null);
    }
  };

  if (error) throw error;

  const patientCards = filtered.map((p) => ({
    id: p.id,
    firstName: p.firstName,
    lastName: p.lastName,
    room: p.room,
    mrn: p.mrn,
    activeSessionId: p.activeSessionId,
  }));

  return (
    <ErrorBoundary>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 tablet:flex-row tablet:items-center tablet:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-[hsl(var(--foreground))]">
              Patients
            </h1>
            <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
              {isLoading ? "Loading..." : `${filtered.length} active patients`}
            </p>
          </div>
          <div className="w-full tablet:w-80">
            <PatientSearch value={query} onChange={setQuery} />
          </div>
        </div>

        <PatientList
          patients={patientCards}
          isLoading={isLoading}
          onContinuePrep={handleContinuePrep}
          onStartPrep={handleStartPrep}
        />
      </div>

      {/* Start Prep Modal */}
      <Modal open={!!startPrepPatientId} onOpenChange={(open) => !open && handleCloseModal()}>
        <ModalContent className="max-h-[80vh] overflow-y-auto">
          <ModalHeader>
            <ModalTitle>Start New Prep</ModalTitle>
            <ModalDescription>Select a complaint category to begin the checklist.</ModalDescription>
          </ModalHeader>

          <div className="space-y-4 px-6 pb-2">
            {createSession.isError && (
              <Alert variant="error" onDismiss={() => createSession.reset()}>
                {createSession.error?.message ?? "Failed to create session. Please try again."}
              </Alert>
            )}

            <ComplaintSelector
              selected={selectedCategoryId}
              onSelect={(cat) => setSelectedCategoryId(cat.id)}
            />

            <Input
              label="Chief Complaint (optional)"
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              placeholder="Brief description of the concern..."
            />

            {/* Mode toggle */}
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-[hsl(var(--foreground))]">Mode</p>
              <div className="flex gap-2">
                <Button
                  variant={mode === "RAPID" ? "primary" : "outline"}
                  size="sm"
                  onClick={() => setMode("RAPID")}
                  type="button"
                >
                  Rapid
                </Button>
                <Button
                  variant={mode === "FULL" ? "primary" : "outline"}
                  size="sm"
                  onClick={() => setMode("FULL")}
                  type="button"
                >
                  Full
                </Button>
              </div>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">
                {mode === "RAPID"
                  ? "Required questions only — faster for urgent calls."
                  : "Full assessment with additional questions."}
              </p>
            </div>
          </div>

          <ModalFooter>
            <ModalClose asChild>
              <Button variant="outline" disabled={createSession.isPending}>
                Cancel
              </Button>
            </ModalClose>
            <Button
              onClick={handleSubmitPrep}
              disabled={!selectedCategoryId || createSession.isPending}
            >
              {createSession.isPending ? (
                <>
                  <Spinner size="sm" className="mr-2" />
                  Creating...
                </>
              ) : (
                "Start Prep"
              )}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </ErrorBoundary>
  );
}
