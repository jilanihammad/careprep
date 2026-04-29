"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Activity, Search, Users } from "lucide-react";
import { useAuth } from "@/providers/auth-provider";
import { ErrorBoundary } from "@/components/error-boundary";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { useCreatePatient } from "../hooks/useCreatePatient";
import { ComplaintSelector } from "@/features/checklist/components/ComplaintSelector";
import { useCreateSession } from "@/features/checklist/hooks/useCreateSession";
import { useTasks } from "@/features/tasks/hooks/useTasks";

export function PatientRosterContainer() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();
  const { data: patients, isLoading, error } = usePatients(user?.fid);
  const { data: openTasks } = useTasks({ status: "OPEN" });
  const { query, setQuery, filtered } = usePatientSearch(patients);
  const createSession = useCreateSession();
  const createPatient = useCreatePatient();
  const isAdmin = user?.role === "FACILITY_ADMIN" || user?.role === "SUPER_ADMIN";

  // Start Prep modal state
  const [startPrepPatientId, setStartPrepPatientId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [chiefComplaint, setChiefComplaint] = useState("");
  const [mode, setMode] = useState<"RAPID" | "FULL">("RAPID");
  const [addPatientOpen, setAddPatientOpen] = useState(false);
  const [newPatientName, setNewPatientName] = useState("");
  const [newPatientMrn, setNewPatientMrn] = useState("");
  const [newPatientDob, setNewPatientDob] = useState("");
  const [newPatientRoom, setNewPatientRoom] = useState("");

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

  const resetAddPatientForm = () => {
    setNewPatientName("");
    setNewPatientMrn("");
    setNewPatientDob("");
    setNewPatientRoom("");
  };

  const handleCloseAddPatient = () => {
    if (!createPatient.isPending) {
      setAddPatientOpen(false);
      createPatient.reset();
      resetAddPatientForm();
    }
  };

  const handleCreatePatient = () => {
    if (!user?.fid) return;
    createPatient.mutate(
      {
        facilityId: user.fid,
        name: newPatientName.trim(),
        mrn: newPatientMrn.trim(),
        dob: newPatientDob,
        roomNumber: newPatientRoom.trim() || undefined,
      },
      {
        onSuccess: () => {
          handleCloseAddPatient();
        },
      },
    );
  };

  const totalPatients = patients?.length ?? 0;
  const activeSessions = useMemo(
    () => (patients ?? []).filter((patient) => patient.activeSessionId).length,
    [patients],
  );

  if (error) throw error;

  if (isAuthLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="text-center">
          <Spinner size="lg" />
          <p className="mt-3 text-sm text-[hsl(var(--muted-foreground))]">
            Restoring your facility workspace...
          </p>
        </div>
      </div>
    );
  }

  if (!user?.fid) {
    return (
      <ErrorBoundary>
        <section className="hero-panel rounded-[1.8rem] p-6 text-center">
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
            Session required
          </p>
          <h2 className="mt-4 font-heading text-3xl font-semibold text-[hsl(var(--foreground))]">
            CarePrep could not restore your facility session.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-[hsl(var(--muted-foreground))]">
            Sign in again to load the real patient roster. This prevents the page from showing an
            incorrect empty facility state.
          </p>
          <div className="mt-6">
            <Button asChild>
              <Link href="/login">Go to login</Link>
            </Button>
          </div>
        </section>
      </ErrorBoundary>
    );
  }

  const patientCards = filtered.map((p) => {
    const patientTasks = openTasks?.tasks.filter((task) => task.patientId === p.id) ?? [];
    const overdueTaskCount = patientTasks.filter(
      (task) => task.dueAt && new Date(task.dueAt).getTime() < Date.now(),
    ).length;
    return {
      id: p.id,
      firstName: p.firstName,
      lastName: p.lastName,
      room: p.room,
      mrn: p.mrn,
      activeSessionId: p.activeSessionId,
      openTaskCount: patientTasks.length,
      overdueTaskCount,
    };
  });

  return (
    <ErrorBoundary>
      <div className="space-y-6">
        <section className="hero-panel rounded-[1.8rem] p-5 tablet:p-6">
          <div className="flex flex-col gap-5 desktop:flex-row desktop:items-end desktop:justify-between">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-3">
                <span className="eyebrow">
                  <Users className="h-3.5 w-3.5" />
                  Live patient roster
                </span>
                <Badge variant="info">{isLoading ? "Syncing" : `${filtered.length} visible`}</Badge>
              </div>

              <h2 className="mt-4 text-3xl font-semibold text-[hsl(var(--foreground))] tablet:text-4xl">
                Keep roster review and prep starts in one polished workspace.
              </h2>
              <p className="mt-3 max-w-xl text-base leading-7 text-[hsl(var(--muted-foreground))]">
                Search across active patients, resume in-flight prep sessions, or start a new
                checklist without leaving the main roster.
              </p>
            </div>

            <div className="grid gap-3 tablet:grid-cols-3 desktop:min-w-[440px]">
              <div className="rounded-[1.4rem] border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.82)] p-4 shadow-card">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
                  Total patients
                </p>
                <p className="mt-3 font-heading text-3xl font-semibold text-[hsl(var(--foreground))]">
                  {totalPatients}
                </p>
              </div>
              <div className="rounded-[1.4rem] border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.82)] p-4 shadow-card">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
                  Active prep
                </p>
                <p className="mt-3 flex items-center gap-2 font-heading text-3xl font-semibold text-[hsl(var(--foreground))]">
                  <Activity className="h-5 w-5 text-[hsl(var(--clinical))]" />
                  {activeSessions}
                </p>
              </div>
              <div className="rounded-[1.4rem] border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.82)] p-4 shadow-card">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
                  Search state
                </p>
                <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-[hsl(var(--foreground))]">
                  <Search className="h-4 w-4 text-[hsl(var(--primary))]" />
                  {query.trim() ? `"${query}"` : "Viewing all patients"}
                </p>
              </div>
            </div>
          </div>
        </section>

        <div className="flex flex-col gap-4 rounded-[1.6rem] border border-[hsl(var(--border)/0.9)] bg-[hsl(var(--card)/0.72)] p-4 shadow-card tablet:flex-row tablet:items-center tablet:justify-between tablet:p-5">
          <div>
            <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
              Patient search
            </p>
            <p className="mt-1 text-sm text-[hsl(var(--foreground))]">
              {isLoading
                ? "Loading patient roster..."
                : `${filtered.length} of ${totalPatients} patients shown`}
            </p>
            {!isLoading ? (
              <p className="mt-2 text-xs leading-5 text-[hsl(var(--muted-foreground))]">
                Demo data includes Alice (in progress), Robert (ready), Maria (completed), and
                empty-start patients Helen and James.
              </p>
            ) : null}
          </div>
          <div className="flex w-full flex-col gap-3 tablet:w-auto tablet:flex-row tablet:items-center">
            <div className="w-full tablet:w-[24rem]">
              <PatientSearch value={query} onChange={setQuery} />
            </div>
            {isAdmin ? (
              <Button
                type="button"
                variant="primary"
                onClick={() => setAddPatientOpen(true)}
                className="min-h-[2.75rem] whitespace-nowrap"
              >
                Add patient
              </Button>
            ) : null}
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

      <Modal open={addPatientOpen} onOpenChange={(open) => !open && handleCloseAddPatient()}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>Add Patient</ModalTitle>
            <ModalDescription>
              Create a new resident in the facility roster for testing or intake.
            </ModalDescription>
          </ModalHeader>

          <div className="space-y-4 px-6 pb-2">
            {createPatient.isError ? (
              <Alert variant="error" onDismiss={() => createPatient.reset()}>
                {createPatient.error?.message ?? "Failed to add patient. Please try again."}
              </Alert>
            ) : null}

            <Input
              label="Full name"
              value={newPatientName}
              onChange={(e) => setNewPatientName(e.target.value)}
              placeholder="e.g., Evelyn Carter"
              required
            />
            <Input
              label="MRN"
              value={newPatientMrn}
              onChange={(e) => setNewPatientMrn(e.target.value)}
              placeholder="e.g., MRN-10006"
              required
            />
            <Input
              label="Date of birth"
              type="date"
              value={newPatientDob}
              onChange={(e) => setNewPatientDob(e.target.value)}
              required
            />
            <Input
              label="Room"
              value={newPatientRoom}
              onChange={(e) => setNewPatientRoom(e.target.value)}
              placeholder="e.g., 106B"
            />
          </div>

          <ModalFooter>
            <ModalClose asChild>
              <Button variant="outline" disabled={createPatient.isPending}>
                Cancel
              </Button>
            </ModalClose>
            <Button
              onClick={handleCreatePatient}
              disabled={
                createPatient.isPending ||
                !newPatientName.trim() ||
                !newPatientMrn.trim() ||
                !newPatientDob
              }
            >
              {createPatient.isPending ? (
                <>
                  <Spinner size="sm" className="mr-2" />
                  Adding...
                </>
              ) : (
                "Add patient"
              )}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </ErrorBoundary>
  );
}
