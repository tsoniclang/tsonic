import type {
  AdmitProgramReadyRow,
  CanonicalizeProgram,
  CreateProgramVerificationWork,
  CreateTirReadyReadAdmission,
  Instantiate,
  SpecializeTir,
  VerifyModuleBodies,
  VerifyProgramIndex,
} from "./contract.js";
import { canonicalizeProgram as canonicalize } from "./canonical.js";
import { instantiate as instantiateArtifact, specializeTir as specialize } from "./instantiate.js";
import { verifyProgramIndex as verifyIndex } from "./verify-index.js";
import { verifyModuleBodies as verifyModule } from "./verify-module.js";
import { createProgramVerificationWork as createWork, tirReadyReadAdmission as createTirAdmission } from "./verification-work.js";
import { admitProgramReadyRow as admitReady } from "./work.js";

export const canonicalizeProgram: CanonicalizeProgram = canonicalize;
export const createProgramVerificationWork: CreateProgramVerificationWork = createWork;
export const tirReadyReadAdmission: CreateTirReadyReadAdmission = createTirAdmission;
export const admitProgramReadyRow: AdmitProgramReadyRow = admitReady;
export const verifyProgramIndex: VerifyProgramIndex = verifyIndex;
export const verifyModuleBodies: VerifyModuleBodies = verifyModule;
export const instantiate: Instantiate = instantiateArtifact;
export const specializeTir: SpecializeTir = specialize;
