export const keyIssues = {
  invalid: "Invalid key or token. Check the value and expiration date.",
  expired: "This credential has expired. Replace it with a new one.",
  balance:
    "The service reports insufficient credit. Check your balance or billing plan.",
  limited: "Request limit reached. Wait before trying again.",
  permission:
    "Access denied. Check the service permissions for this credential.",
  unavailable: "The service could not be reached or verified. Try again later.",
  storage:
    "The stored credential could not be opened. Replace it or contact your administrator.",
} as const;
export type KeyIssue = keyof typeof keyIssues;
export type PersonalService = {
  id: string;
  name: string;
  field: string;
  hint: string;
};
export type PersonalKey = {
  id: string;
  service: string;
  issue: KeyIssue | null;
  checked: string;
  revision: string;
};
export type PersonalList = {
  available: boolean;
  services: PersonalService[];
  items: PersonalKey[];
};
