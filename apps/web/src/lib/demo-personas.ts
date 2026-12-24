// Fictional personas only. These identifiers are demo access, not authentication.
export const patients = [
  { id: "10000000-0000-4000-8000-000000000001", name: "Tariro Moyo", language: "English", scenario: "Stable reading" },
  { id: "10000000-0000-4000-8000-000000000002", name: "Rudo Ncube", language: "Ndebele", scenario: "Repeated-pattern review" },
  { id: "10000000-0000-4000-8000-000000000003", name: "Tawanda Chikore", language: "Shona", scenario: "Medication-context review" },
  { id: "10000000-0000-4000-8000-000000000004", name: "Nomsa Dube", language: "Ndebele", scenario: "Overdue review" },
] as const;

export const clinicians = [
  { id: "20000000-0000-4000-8000-000000000001", name: "Dr Chipo Moyo" },
  { id: "20000000-0000-4000-8000-000000000002", name: "Nurse Thandi Ncube" },
] as const;

export function isPatient(id: string): boolean {
  return patients.some((patient) => patient.id === id);
}

export function isClinician(id: string): boolean {
  return clinicians.some((clinician) => clinician.id === id);
}
