import type { UnitRef } from "../diag/contract.js";
import type { TypeInterner } from "../ir-types/contract.js";
import { readSignature, readType } from "../ir-types/index.js";
import type { LowerMirDefs, LowerMirDeps, LowerMirLimits } from "../lower-mir/contract.js";

export interface LowerMirRun {
  readonly interner: TypeInterner;
  readonly defs: LowerMirDefs;
  /** The size limit of one lowered graph (`LowerMirLimits`). Its place in `CompilerLimits` is NEEDS-W4 D2. */
  readonly lowering: LowerMirLimits;
  readonly fieldInitializerOf: LowerMirDeps["fieldInitializerOf"];
  readonly nativeFieldOf?: LowerMirDeps["nativeFieldOf"];
}

/** The deps of `lowerToMir` for one query unit: the run's type and signature views, the canonical types and the size limit. */
export function lowerMirDeps(run: LowerMirRun, unit: UnitRef): LowerMirDeps {
  return { defs: run.defs, typeOf: type => readType(run.interner, type), signatureOf: signature => readSignature(run.interner, signature),
    fieldInitializerOf: run.fieldInitializerOf,
    ...(run.nativeFieldOf === undefined ? {} : { nativeFieldOf: run.nativeFieldOf }), limits: run.lowering, unit };
}
