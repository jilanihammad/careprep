// Seed file — synthetic data only (no real PHI)
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Seed must not run in production");
  }

  console.log("Seeding database with synthetic data...");

  // 1. Organization
  const org = await prisma.organization.upsert({
    where: { id: "00000000-0000-4000-a000-000000000001" },
    update: {},
    create: {
      id: "00000000-0000-4000-a000-000000000001",
      name: "Sunrise Senior Living",
      address: "123 Careview Drive, Springfield, IL 62701",
      subscriptionTier: "PROFESSIONAL",
      settings: {
        sessionTimeoutMinutes: 30,
        defaultMode: "RAPID",
        emergencyProtocol: {
          enabled: true,
          notifyRoles: ["CHARGE_NURSE", "FACILITY_ADMIN"],
          escalationMinutes: 15,
        },
      },
    },
  });

  // 2. Users (one per role)
  const users = await Promise.all([
    prisma.user.upsert({
      where: { email: "nurse@demo.careprep.dev" },
      update: {},
      create: {
        id: "00000000-0000-4000-a000-000000000010",
        email: "nurse@demo.careprep.dev",
        name: "Dana Reeves",
        role: "NURSE",
      },
    }),
    prisma.user.upsert({
      where: { email: "charge@demo.careprep.dev" },
      update: {},
      create: {
        id: "00000000-0000-4000-a000-000000000011",
        email: "charge@demo.careprep.dev",
        name: "Marcus Chen",
        role: "CHARGE_NURSE",
      },
    }),
    prisma.user.upsert({
      where: { email: "admin@demo.careprep.dev" },
      update: {},
      create: {
        id: "00000000-0000-4000-a000-000000000012",
        email: "admin@demo.careprep.dev",
        name: "Priya Sharma",
        role: "FACILITY_ADMIN",
      },
    }),
    prisma.user.upsert({
      where: { email: "super@demo.careprep.dev" },
      update: {},
      create: {
        id: "00000000-0000-4000-a000-000000000013",
        email: "super@demo.careprep.dev",
        name: "Jordan Park",
        role: "SUPER_ADMIN",
      },
    }),
  ]);

  // 3. UserFacility entries linking all users to demo org
  for (const user of users) {
    await prisma.userFacility.upsert({
      where: {
        userId_facilityId: { userId: user.id, facilityId: org.id },
      },
      update: {},
      create: { userId: user.id, facilityId: org.id },
    });
  }

  // 4. ComplaintCategories (16 reference entries)
  const categories = [
    { code: "SHORTNESS_OF_BREATH", label: "Shortness of Breath" },
    { code: "CHEST_PAIN", label: "Chest Pain" },
    { code: "FEVER", label: "Fever" },
    { code: "FALL", label: "Fall" },
    { code: "MENTAL_STATUS_CHANGE", label: "Mental Status Change" },
    { code: "PAIN", label: "Pain" },
    { code: "MEDICATION_ISSUE", label: "Medication Issue" },
    { code: "WOUND_CONCERN", label: "Wound Concern" },
    { code: "ABNORMAL_VITALS", label: "Abnormal Vitals" },
    { code: "BEHAVIORAL_CONCERN", label: "Behavioral Concern" },
    { code: "NAUSEA_VOMITING", label: "Nausea / Vomiting" },
    { code: "URINARY_CONCERN", label: "Urinary Concern" },
    { code: "SKIN_INTEGRITY", label: "Skin Integrity" },
    { code: "GI_CONCERN", label: "GI Concern" },
    { code: "REFUSAL_OF_CARE", label: "Refusal of Care" },
    { code: "OTHER", label: "Other" },
  ];

  for (let i = 0; i < categories.length; i++) {
    const cat = categories[i]!;
    await prisma.complaintCategory.upsert({
      where: { code: cat.code },
      update: {},
      create: { code: cat.code, label: cat.label, sortOrder: i + 1 },
    });
  }

  // 5. Sample Patients (synthetic — no real PHI)
  const patients = [
    { mrn: "MRN-10001", name: "enc:Alice_Johnson", dob: "enc:1942-03-15", room: "101A" },
    { mrn: "MRN-10002", name: "enc:Robert_Smith", dob: "enc:1938-07-22", room: "102B" },
    { mrn: "MRN-10003", name: "enc:Maria_Garcia", dob: "enc:1945-11-08", room: "103A" },
    { mrn: "MRN-10004", name: "enc:James_Williams", dob: "enc:1950-01-30", room: "104C" },
    { mrn: "MRN-10005", name: "enc:Helen_Brown", dob: "enc:1940-09-12", room: "105A" },
  ];

  for (const p of patients) {
    await prisma.patient.upsert({
      where: {
        facilityId_mrn: { facilityId: org.id, mrn: p.mrn },
      },
      update: {},
      create: {
        facilityId: org.id,
        mrn: p.mrn,
        nameEncrypted: p.name,
        dobEncrypted: p.dob,
        roomNumber: p.room,
        status: "ACTIVE",
      },
    });
  }

  // 6. Sample QuestionBankItems
  const questionBankItems = [
    {
      category: "SHORTNESS_OF_BREATH",
      questionText: "When did the shortness of breath begin?",
      answerType: "TIMESTAMP" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "SHORTNESS_OF_BREATH",
      questionText: "Current oxygen saturation (SpO2)?",
      answerType: "NUMERIC" as const,
      units: "%",
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "CHEST_PAIN",
      questionText: "Is the pain radiating to the arm, jaw, or back?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "FALL",
      questionText: "Was the fall witnessed?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "FALL",
      questionText: "Describe mechanism of fall",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "FEVER",
      questionText: "Current temperature reading?",
      answerType: "NUMERIC" as const,
      units: "°F",
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "PAIN",
      questionText: "Pain severity (0-10 scale)?",
      answerType: "NUMERIC" as const,
      units: "0-10",
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "MEDICATION_ISSUE",
      questionText: "Which medications are involved?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
  ];

  for (const q of questionBankItems) {
    // Use questionText + category as a rough idempotency check
    const existing = await prisma.questionBankItem.findFirst({
      where: { questionText: q.questionText, category: q.category },
    });
    if (!existing) {
      await prisma.questionBankItem.create({
        data: {
          facilityId: null, // global
          category: q.category,
          questionText: q.questionText,
          answerType: q.answerType,
          units: q.units ?? null,
          applicableModes: q.applicableModes,
          isRequired: q.isRequired,
          reviewStatus: "APPROVED",
        },
      });
    }
  }

  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
