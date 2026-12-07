import type { CreateSpecializationWork, CreateTirReadyReadAdmission, SpecializeTir } from "./contract.js";
import { specializeTir as specialize } from "./instantiate.js";
import { createSpecializationWork as createWork, tirReadyReadAdmission as createTirAdmission } from "./specialization-work.js";

export const createSpecializationWork: CreateSpecializationWork = createWork;
export const tirReadyReadAdmission: CreateTirReadyReadAdmission = createTirAdmission;
export const specializeTir: SpecializeTir = specialize;
