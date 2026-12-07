import type { TypeExpansionLimits } from "../ir-types/contract.js";

export interface SpecializationLimits {
  readonly maximumCreatedRecords: number;
  readonly typeExpansion: TypeExpansionLimits;
}

export interface InstantiationLimits extends SpecializationLimits {
  readonly maximumWork: number;
}
