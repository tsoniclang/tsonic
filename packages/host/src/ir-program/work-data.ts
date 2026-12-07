import type { TypeExpansionLimits } from "../ir-types/contract.js";

export interface ProgramVerificationLimits {
  readonly maximumCreatedRecords: number;
  readonly maximumBindingVectorsPerArtifact: number;
  readonly typeExpansion: TypeExpansionLimits;
}

export interface InstantiationLimits extends ProgramVerificationLimits {
  readonly maximumWork: number;
}
