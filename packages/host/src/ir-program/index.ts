import type { CreateProgramVerificationWork, CreateTirReadyReadAdmission, SpecializeTir } from "./contract.js";
import { specializeTir as specialize } from "./instantiate.js";
import { createProgramVerificationWork as createWork, tirReadyReadAdmission as createTirAdmission } from "./verification-work.js";

export const createProgramVerificationWork: CreateProgramVerificationWork = createWork;
export const tirReadyReadAdmission: CreateTirReadyReadAdmission = createTirAdmission;
export const specializeTir: SpecializeTir = specialize;
