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
  // Password: CarePrep2026! (bcrypt 12 rounds) — synthetic dev only
  const passwordHash = "$2b$12$xuK6azFYWbRSnGt8j/6/v.TbF/ZPzMqLganOClmONYpWQRLtOVE2u";

  const users = await Promise.all([
    prisma.user.upsert({
      where: { email: "nurse@demo.careprep.dev" },
      update: { passwordHash },
      create: {
        id: "00000000-0000-4000-a000-000000000010",
        email: "nurse@demo.careprep.dev",
        name: "Dana Reeves",
        role: "NURSE",
        passwordHash,
      },
    }),
    prisma.user.upsert({
      where: { email: "charge@demo.careprep.dev" },
      update: { passwordHash },
      create: {
        id: "00000000-0000-4000-a000-000000000011",
        email: "charge@demo.careprep.dev",
        name: "Marcus Chen",
        role: "CHARGE_NURSE",
        passwordHash,
      },
    }),
    prisma.user.upsert({
      where: { email: "admin@demo.careprep.dev" },
      update: { passwordHash },
      create: {
        id: "00000000-0000-4000-a000-000000000012",
        email: "admin@demo.careprep.dev",
        name: "Priya Sharma",
        role: "FACILITY_ADMIN",
        passwordHash,
      },
    }),
    prisma.user.upsert({
      where: { email: "super@demo.careprep.dev" },
      update: { passwordHash },
      create: {
        id: "00000000-0000-4000-a000-000000000013",
        email: "super@demo.careprep.dev",
        name: "Jordan Park",
        role: "SUPER_ADMIN",
        passwordHash,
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

  // 6. QuestionBankItems — 96 clinically realistic questions across all 16 categories
  const questionBankItems = [
    // --- SHORTNESS_OF_BREATH (6) ---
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
      category: "SHORTNESS_OF_BREATH",
      questionText: "Is the resident on supplemental oxygen?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "SHORTNESS_OF_BREATH",
      questionText: "Current respiratory rate?",
      answerType: "NUMERIC" as const,
      units: "breaths/min",
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "SHORTNESS_OF_BREATH",
      questionText: "Is the dyspnea worse with exertion or at rest?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "SHORTNESS_OF_BREATH",
      questionText: "Any associated cough or wheezing?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },

    // --- CHEST_PAIN (6) ---
    {
      category: "CHEST_PAIN",
      questionText: "Is the pain radiating to the arm, jaw, or back?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "CHEST_PAIN",
      questionText: "When did the chest pain start?",
      answerType: "TIMESTAMP" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "CHEST_PAIN",
      questionText: "Pain severity (0-10 scale)?",
      answerType: "NUMERIC" as const,
      units: "0-10",
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "CHEST_PAIN",
      questionText: "Is the pain worsened by breathing or movement?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "CHEST_PAIN",
      questionText: "Any associated diaphoresis or nausea?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "CHEST_PAIN",
      questionText: "Describe the quality of pain (sharp, dull, pressure)?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },

    // --- FEVER (6) ---
    {
      category: "FEVER",
      questionText: "Current temperature reading?",
      answerType: "NUMERIC" as const,
      units: "°F",
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "FEVER",
      questionText: "When was the fever first noted?",
      answerType: "TIMESTAMP" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "FEVER",
      questionText: "Has an antipyretic been administered?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "FEVER",
      questionText: "Any associated chills or rigors?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "FEVER",
      questionText: "Any recent antibiotic use?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "FEVER",
      questionText: "Any signs of localized infection (wound, urinary, respiratory)?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },

    // --- FALL (6) ---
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
      category: "FALL",
      questionText: "Did the resident hit their head?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "FALL",
      questionText: "Any loss of consciousness?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "FALL",
      questionText: "Is the resident on anticoagulants?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "FALL",
      questionText: "Any visible injury, swelling, or deformity?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },

    // --- MENTAL_STATUS_CHANGE (6) ---
    {
      category: "MENTAL_STATUS_CHANGE",
      questionText: "What is the resident's baseline mental status?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "MENTAL_STATUS_CHANGE",
      questionText: "When was the change first noticed?",
      answerType: "TIMESTAMP" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "MENTAL_STATUS_CHANGE",
      questionText: "Is the resident oriented to person, place, and time?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "MENTAL_STATUS_CHANGE",
      questionText: "Any recent medication changes?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "MENTAL_STATUS_CHANGE",
      questionText: "Current blood glucose level?",
      answerType: "NUMERIC" as const,
      units: "mg/dL",
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "MENTAL_STATUS_CHANGE",
      questionText: "Any recent fall, infection, or UTI symptoms?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },

    // --- PAIN (6) ---
    {
      category: "PAIN",
      questionText: "Pain severity (0-10 scale)?",
      answerType: "NUMERIC" as const,
      units: "0-10",
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "PAIN",
      questionText: "Where is the pain located?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "PAIN",
      questionText: "When did the pain begin?",
      answerType: "TIMESTAMP" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "PAIN",
      questionText: "Is the pain constant or intermittent?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "PAIN",
      questionText: "Has any pain medication been given?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "PAIN",
      questionText: "Any associated numbness or tingling?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },

    // --- MEDICATION_ISSUE (6) ---
    {
      category: "MEDICATION_ISSUE",
      questionText: "Which medications are involved?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "MEDICATION_ISSUE",
      questionText: "Was the medication administered as prescribed?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "MEDICATION_ISSUE",
      questionText: "What is the nature of the issue (missed dose, wrong dose, adverse reaction)?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "MEDICATION_ISSUE",
      questionText: "When was the medication last administered?",
      answerType: "TIMESTAMP" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "MEDICATION_ISSUE",
      questionText: "Any observed adverse reactions or symptoms?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "MEDICATION_ISSUE",
      questionText: "Has the prescribing provider been notified?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },

    // --- WOUND_CONCERN (6) ---
    {
      category: "WOUND_CONCERN",
      questionText: "Where is the wound located?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "WOUND_CONCERN",
      questionText: "Approximate wound size (length x width)?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "WOUND_CONCERN",
      questionText: "Is there any drainage or exudate?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "WOUND_CONCERN",
      questionText: "Any signs of infection (redness, warmth, odor)?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "WOUND_CONCERN",
      questionText: "When was the wound first identified?",
      answerType: "TIMESTAMP" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "WOUND_CONCERN",
      questionText: "Current wound care treatment in place?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },

    // --- ABNORMAL_VITALS (6) ---
    {
      category: "ABNORMAL_VITALS",
      questionText: "Which vital sign is abnormal?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "ABNORMAL_VITALS",
      questionText: "Current blood pressure reading?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "ABNORMAL_VITALS",
      questionText: "Current heart rate?",
      answerType: "NUMERIC" as const,
      units: "bpm",
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "ABNORMAL_VITALS",
      questionText: "Is this a new finding or a change from baseline?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "ABNORMAL_VITALS",
      questionText: "Is the resident symptomatic (dizzy, diaphoretic, SOB)?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "ABNORMAL_VITALS",
      questionText: "Any recent medication changes that may affect vitals?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },

    // --- BEHAVIORAL_CONCERN (6) ---
    {
      category: "BEHAVIORAL_CONCERN",
      questionText: "Describe the behavioral concern",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "BEHAVIORAL_CONCERN",
      questionText: "When did the behavior start?",
      answerType: "TIMESTAMP" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "BEHAVIORAL_CONCERN",
      questionText: "Is the resident a danger to self or others?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "BEHAVIORAL_CONCERN",
      questionText: "Any known triggers or precipitating events?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "BEHAVIORAL_CONCERN",
      questionText: "Is this a change from the resident's baseline behavior?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "BEHAVIORAL_CONCERN",
      questionText: "Any current PRN behavioral medications available?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },

    // --- NAUSEA_VOMITING (6) ---
    {
      category: "NAUSEA_VOMITING",
      questionText: "When did nausea/vomiting begin?",
      answerType: "TIMESTAMP" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "NAUSEA_VOMITING",
      questionText: "How many episodes of vomiting?",
      answerType: "NUMERIC" as const,
      units: "episodes",
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "NAUSEA_VOMITING",
      questionText: "Is the resident able to tolerate oral fluids?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "NAUSEA_VOMITING",
      questionText: "Any blood in the vomitus?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "NAUSEA_VOMITING",
      questionText: "Any associated abdominal pain or diarrhea?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "NAUSEA_VOMITING",
      questionText: "Has an antiemetic been administered?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },

    // --- URINARY_CONCERN (6) ---
    {
      category: "URINARY_CONCERN",
      questionText: "What is the urinary complaint (frequency, urgency, pain, blood)?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "URINARY_CONCERN",
      questionText: "When did the symptoms begin?",
      answerType: "TIMESTAMP" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "URINARY_CONCERN",
      questionText: "Is there visible blood in the urine?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "URINARY_CONCERN",
      questionText: "Does the resident have an indwelling catheter?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "URINARY_CONCERN",
      questionText: "Current temperature (fever screen)?",
      answerType: "NUMERIC" as const,
      units: "°F",
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "URINARY_CONCERN",
      questionText: "Any associated mental status changes?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },

    // --- SKIN_INTEGRITY (6) ---
    {
      category: "SKIN_INTEGRITY",
      questionText: "Location of the skin concern?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "SKIN_INTEGRITY",
      questionText: "Is there a break in the skin?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "SKIN_INTEGRITY",
      questionText: "Describe the appearance (color, blanching, staging)?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "SKIN_INTEGRITY",
      questionText: "Is the area over a bony prominence?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "SKIN_INTEGRITY",
      questionText: "When was the skin change first noted?",
      answerType: "TIMESTAMP" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "SKIN_INTEGRITY",
      questionText: "Current turning/repositioning schedule in place?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },

    // --- GI_CONCERN (6) ---
    {
      category: "GI_CONCERN",
      questionText: "What is the GI complaint (diarrhea, constipation, bloating)?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "GI_CONCERN",
      questionText: "When was the last bowel movement?",
      answerType: "TIMESTAMP" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "GI_CONCERN",
      questionText: "Any abdominal distension or tenderness?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "GI_CONCERN",
      questionText: "Any blood in stool?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "GI_CONCERN",
      questionText: "Is the resident tolerating their current diet?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "GI_CONCERN",
      questionText: "Any recent antibiotic use (C. diff risk)?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },

    // --- REFUSAL_OF_CARE (6) ---
    {
      category: "REFUSAL_OF_CARE",
      questionText: "What care is the resident refusing?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "REFUSAL_OF_CARE",
      questionText: "Has the resident been informed of the risks of refusal?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "REFUSAL_OF_CARE",
      questionText: "Does the resident have decision-making capacity?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "REFUSAL_OF_CARE",
      questionText: "Has the healthcare proxy or family been notified?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "REFUSAL_OF_CARE",
      questionText: "Reason given by resident for refusal?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "REFUSAL_OF_CARE",
      questionText: "Is there an advance directive on file?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },

    // --- OTHER (6) ---
    {
      category: "OTHER",
      questionText: "Describe the primary concern",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "OTHER",
      questionText: "When did the issue begin?",
      answerType: "TIMESTAMP" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "OTHER",
      questionText: "Is the resident in acute distress?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "OTHER",
      questionText: "Current vital signs within normal limits?",
      answerType: "YES_NO" as const,
      applicableModes: ["RAPID" as const, "FULL" as const],
      isRequired: true,
    },
    {
      category: "OTHER",
      questionText: "Any relevant recent history or context?",
      answerType: "FREE_TEXT" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
    },
    {
      category: "OTHER",
      questionText: "Has the provider been contacted?",
      answerType: "YES_NO" as const,
      applicableModes: ["FULL" as const],
      isRequired: false,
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
