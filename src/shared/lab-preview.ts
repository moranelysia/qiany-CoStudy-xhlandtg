export type LabPreviewRequest =
  | { kind: 'forces'; theta: number }
  | { kind: 'circuit'; voltmeter: 'parallel' | 'series' }

export type LabPreviewResult =
  | { ok: true; svg: string; valid: boolean; issues: string[]; summary: string }
  | { ok: false; error: string }
