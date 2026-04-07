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

  // 7. Sessions — 3 clinically realistic demo sessions for 3 of 5 patients
  // Deterministic UUIDs for idempotent seeding
  const SESSION_IDS = {
    alice: "00000000-0000-4000-a000-000000000101",
    robert: "00000000-0000-4000-a000-000000000102",
    maria: "00000000-0000-4000-a000-000000000103",
  };

  // Look up patient IDs (seeded above, keyed by MRN)
  const alicePatient = await prisma.patient.findFirst({ where: { mrn: "MRN-10001", facilityId: org.id } });
  const robertPatient = await prisma.patient.findFirst({ where: { mrn: "MRN-10002", facilityId: org.id } });
  const mariaPatient = await prisma.patient.findFirst({ where: { mrn: "MRN-10003", facilityId: org.id } });

  // Look up complaint category IDs
  const sobCategory = await prisma.complaintCategory.findFirst({ where: { code: "SHORTNESS_OF_BREATH" } });
  const fallCategory = await prisma.complaintCategory.findFirst({ where: { code: "FALL" } });
  const feverCategory = await prisma.complaintCategory.findFirst({ where: { code: "FEVER" } });

  if (alicePatient && robertPatient && mariaPatient && sobCategory && fallCategory && feverCategory) {
    const nurseId = "00000000-0000-4000-a000-000000000010"; // Dana Reeves

    // --- Session 1: Alice Johnson — Shortness of Breath (IN_PROGRESS, partial checklist) ---
    await prisma.session.upsert({
      where: { id: SESSION_IDS.alice },
      update: {},
      create: {
        id: SESSION_IDS.alice,
        userId: nurseId,
        patientId: alicePatient.id,
        facilityId: org.id,
        complaintCategoryId: sobCategory.id,
        chiefComplaintText: "New-onset shortness of breath, started ~2 hours ago",
        mode: "FULL",
        priority: "URGENT",
        status: "IN_PROGRESS",
        checklistJson: {
          schema_version: 1,
          generatedAt: new Date().toISOString(),
          source: "deterministic",
          sections: [
            {
              id: "sec-sob-1",
              title: "Respiratory Assessment",
              questions: [
                { id: "q-sob-onset", text: "When did the shortness of breath begin?", type: "TIMESTAMP", required: true, source: "required" },
                { id: "q-sob-spo2", text: "Current oxygen saturation (SpO2)?", type: "NUMERIC", required: true, source: "required" },
                { id: "q-sob-o2", text: "Is the resident on supplemental oxygen?", type: "YES_NO", required: true, source: "required" },
                { id: "q-sob-rr", text: "Current respiratory rate?", type: "NUMERIC", required: true, source: "required" },
                { id: "q-sob-exertion", text: "Is the dyspnea worse with exertion or at rest?", type: "FREE_TEXT", required: false, source: "llm" },
                { id: "q-sob-cough", text: "Any associated cough or wheezing?", type: "YES_NO", required: false, source: "llm" },
              ],
            },
          ],
        },
        responsesJson: {
          schema_version: 1,
          answers: {
            "q-sob-onset": { value: "Approximately 2 hours ago, around 2230", answeredAt: new Date().toISOString() },
            "q-sob-spo2": { value: 89, answeredAt: new Date().toISOString() },
            "q-sob-o2": { value: false, answeredAt: new Date().toISOString() },
          },
        },
        readinessJson: {
          ready: false,
          score: 3,
          maxScore: 6,
          missingRequired: ["Current respiratory rate"],
          flags: [
            { type: "LOW_SPO2", message: "SpO2 below 90% — consider supplemental oxygen", severity: "high" },
          ],
        },
        providerMetadata: { version: 1, idempotencyKey: "seed-alice-sob" },
      },
    });

    // --- Session 2: Robert Smith — Fall with Head Strike (READY, all required fields filled) ---
    await prisma.session.upsert({
      where: { id: SESSION_IDS.robert },
      update: {},
      create: {
        id: SESSION_IDS.robert,
        userId: nurseId,
        patientId: robertPatient.id,
        facilityId: org.id,
        complaintCategoryId: fallCategory.id,
        chiefComplaintText: "Witnessed fall in hallway, struck head on floor",
        mode: "FULL",
        priority: "URGENT",
        status: "READY",
        checklistJson: {
          schema_version: 1,
          generatedAt: new Date().toISOString(),
          source: "deterministic",
          sections: [
            {
              id: "sec-fall-1",
              title: "Fall Assessment",
              questions: [
                { id: "q-fall-witnessed", text: "Was the fall witnessed?", type: "YES_NO", required: true, source: "required" },
                { id: "q-fall-mechanism", text: "Describe mechanism of fall", type: "FREE_TEXT", required: false, source: "llm" },
                { id: "q-fall-head", text: "Did the resident hit their head?", type: "YES_NO", required: true, source: "required" },
                { id: "q-fall-loc", text: "Any loss of consciousness?", type: "YES_NO", required: true, source: "required" },
                { id: "q-fall-anticoag", text: "Is the resident on anticoagulants?", type: "YES_NO", required: true, source: "required" },
                { id: "q-fall-injury", text: "Any visible injury, swelling, or deformity?", type: "FREE_TEXT", required: false, source: "llm" },
              ],
            },
          ],
        },
        responsesJson: {
          schema_version: 1,
          answers: {
            "q-fall-witnessed": { value: true, answeredAt: new Date().toISOString() },
            "q-fall-mechanism": { value: "Resident was ambulating in hallway with walker, lost balance and fell forward. Walker slid to the right. Resident struck forehead on linoleum floor.", answeredAt: new Date().toISOString() },
            "q-fall-head": { value: true, answeredAt: new Date().toISOString() },
            "q-fall-loc": { value: false, answeredAt: new Date().toISOString() },
            "q-fall-anticoag": { value: true, answeredAt: new Date().toISOString() },
            "q-fall-injury": { value: "2cm laceration on right forehead, actively bleeding. Small hematoma forming. No deformity noted. Resident alert and oriented x3.", answeredAt: new Date().toISOString() },
          },
        },
        readinessJson: {
          ready: true,
          score: 6,
          maxScore: 6,
          missingRequired: [],
          flags: [
            { type: "HEAD_STRIKE", message: "Head strike reported — monitor for neurological changes", severity: "high" },
            { type: "ANTICOAGULANT", message: "Resident on anticoagulants — increased bleeding risk", severity: "critical" },
          ],
        },
        providerMetadata: { version: 1, idempotencyKey: "seed-robert-fall", isEmergency: true },
      },
    });

    // --- Session 3: Maria Garcia — Fever/UTI (COMPLETED, summary + SBAR) ---
    await prisma.session.upsert({
      where: { id: SESSION_IDS.maria },
      update: {},
      create: {
        id: SESSION_IDS.maria,
        userId: nurseId,
        patientId: mariaPatient.id,
        facilityId: org.id,
        complaintCategoryId: feverCategory.id,
        chiefComplaintText: "Fever of 101.4°F with urinary symptoms",
        mode: "FULL",
        priority: "ROUTINE",
        status: "COMPLETED",
        completedAt: new Date(),
        durationSeconds: 420,
        checklistJson: {
          schema_version: 1,
          generatedAt: new Date().toISOString(),
          source: "deterministic",
          sections: [
            {
              id: "sec-fever-1",
              title: "Fever Assessment",
              questions: [
                { id: "q-fever-temp", text: "Current temperature reading?", type: "NUMERIC", required: true, source: "required" },
                { id: "q-fever-onset", text: "When was the fever first noted?", type: "TIMESTAMP", required: true, source: "required" },
                { id: "q-fever-antipyretic", text: "Has an antipyretic been administered?", type: "YES_NO", required: true, source: "required" },
                { id: "q-fever-chills", text: "Any associated chills or rigors?", type: "YES_NO", required: false, source: "llm" },
                { id: "q-fever-abx", text: "Any recent antibiotic use?", type: "YES_NO", required: false, source: "llm" },
                { id: "q-fever-source", text: "Any signs of localized infection (wound, urinary, respiratory)?", type: "FREE_TEXT", required: false, source: "llm" },
              ],
            },
          ],
        },
        responsesJson: {
          schema_version: 1,
          answers: {
            "q-fever-temp": { value: 101.4, answeredAt: new Date().toISOString() },
            "q-fever-onset": { value: "First noted at 2100 during evening med pass", answeredAt: new Date().toISOString() },
            "q-fever-antipyretic": { value: true, answeredAt: new Date().toISOString() },
            "q-fever-chills": { value: true, answeredAt: new Date().toISOString() },
            "q-fever-abx": { value: false, answeredAt: new Date().toISOString() },
            "q-fever-source": { value: "Resident reports dysuria and increased frequency since yesterday. Urine appears cloudy. No wound concerns. Lungs clear on auscultation.", answeredAt: new Date().toISOString() },
          },
        },
        readinessJson: {
          ready: true,
          score: 6,
          maxScore: 6,
          missingRequired: [],
          flags: [],
        },
        summaryText: "Mrs. Garcia is a 80-year-old female presenting with new-onset fever of 101.4°F first noted at 2100 during evening med pass. She reports dysuria and increased urinary frequency since yesterday with cloudy urine. Chills present. Acetaminophen 650mg administered at 2115. No recent antibiotic use. Lungs clear, no wound concerns. Clinical picture is consistent with possible urinary tract infection.",
        handoffText: `**SITUATION**
I am calling about Maria Garcia in room 103A. She is a 80-year-old female with a new fever of 101.4°F and urinary symptoms concerning for UTI.

**BACKGROUND**
Mrs. Garcia has a history of recurrent UTIs. She has not been on recent antibiotics. Her baseline temperature is 97.8°F. Current vitals: T 101.4°F, HR 92, BP 138/82, RR 18, SpO2 96% on room air.

**ASSESSMENT**
I believe Mrs. Garcia has a urinary tract infection based on her fever, dysuria, increased frequency, and cloudy urine. She is hemodynamically stable but uncomfortable with chills.

**RECOMMENDATION**
I would like to request a urinalysis with culture and sensitivity, and ask if you would like to start empiric antibiotics. Acetaminophen 650mg was given at 2115 with plan to recheck temperature in 2 hours.`,
        providerMetadata: { version: 1, idempotencyKey: "seed-maria-fever" },
      },
    });

    console.log("  Sessions seeded (3 of 5 patients)");
  } else {
    console.warn("  Skipped session seeding — missing patient or category references");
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
