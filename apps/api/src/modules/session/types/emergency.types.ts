/** Emergency check result from complaint evaluation. */
export interface EmergencyCheckResult {
  isEmergency: boolean;
  protocol: string | null;
  contacts: string[];
  instructions: string[];
}

/** Configuration for an emergency trigger. */
export interface EmergencyTrigger {
  complaintPatterns: string[];
  protocol: string;
  contacts: string[];
  instructions: string[];
}
