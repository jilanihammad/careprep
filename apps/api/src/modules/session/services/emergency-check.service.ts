import type { EmergencyCheckResult, EmergencyTrigger } from "../types/emergency.types.js";

/**
 * Emergency check service — evaluates complaint text against configured triggers.
 *
 * On error, defaults to most conservative guidance (treat as emergency).
 */

const DEFAULT_TRIGGERS: EmergencyTrigger[] = [
  {
    complaintPatterns: ["chest pain", "chest_pain", "CHEST_PAIN"],
    protocol: "CARDIAC_EMERGENCY",
    contacts: ["charge_nurse", "attending_physician", "rapid_response_team"],
    instructions: [
      "Assess ABCs immediately",
      "Obtain 12-lead ECG within 10 minutes",
      "Establish IV access",
      "Administer oxygen if SpO2 < 94%",
      "Notify charge nurse and attending physician",
    ],
  },
  {
    complaintPatterns: ["fall with head", "head injury", "fall.*head", "FALL"],
    protocol: "FALL_HEAD_INJURY",
    contacts: ["charge_nurse", "attending_physician"],
    instructions: [
      "Assess neurological status (GCS)",
      "Maintain cervical spine precautions",
      "Check for signs of increased intracranial pressure",
      "Document time and mechanism of fall",
      "Notify charge nurse and attending physician",
    ],
  },
];

export class EmergencyCheckService {
  private readonly triggers: EmergencyTrigger[];

  constructor(customTriggers?: EmergencyTrigger[]) {
    this.triggers = customTriggers ?? DEFAULT_TRIGGERS;
  }

  /**
   * Evaluates whether the complaint triggers an emergency protocol.
   * On error, defaults to conservative (emergency = true).
   */
  check(chiefComplaintText: string, complaintCategory: string): EmergencyCheckResult {
    try {
      const normalizedText = chiefComplaintText.toLowerCase().trim();
      const normalizedCategory = complaintCategory.toLowerCase().trim();

      for (const trigger of this.triggers) {
        const matches = trigger.complaintPatterns.some((pattern) => {
          const normalizedPattern = pattern.toLowerCase();
          // Support simple regex patterns
          if (normalizedPattern.includes(".*")) {
            const regex = new RegExp(normalizedPattern);
            return regex.test(normalizedText) || regex.test(normalizedCategory);
          }
          return (
            normalizedText.includes(normalizedPattern) ||
            normalizedCategory.includes(normalizedPattern)
          );
        });

        if (matches) {
          return {
            isEmergency: true,
            protocol: trigger.protocol,
            contacts: [...trigger.contacts],
            instructions: [...trigger.instructions],
          };
        }
      }

      return {
        isEmergency: false,
        protocol: null,
        contacts: [],
        instructions: [],
      };
    } catch {
      // Default to most conservative guidance on error
      return {
        isEmergency: true,
        protocol: "UNKNOWN_EMERGENCY",
        contacts: ["charge_nurse", "attending_physician"],
        instructions: [
          "Unable to evaluate complaint. Treat as potential emergency.",
          "Assess patient immediately and notify charge nurse.",
        ],
      };
    }
  }
}
