import type { Result, UnitRef } from "../diag/contract.js";
import type { DefId, LibraryExportIdentity, SigId, TyId } from "../ids/contract.js";
import type { BodyCaptureRow } from "../ir-infer/contract.js";
import type { BodyInstance, SignatureOf, TypeOf } from "../ir-types/contract.js";
import type { MirBody } from "../ir-mir/contract.js";
import type { TirBody, TirClassReceiver } from "../ir-tir/contract.js";

export interface LowerMirDefs {
  readonly completionSelector: TyId;
  readonly exceptionStorage: TyId;
}

// The size of one lowered body, counting locals, places, constants, statements, blocks with their terminators and
// retained array range rows. Lowering charges before allocating each such record.
export interface LowerMirLimits {
  readonly maximumRecords: number;
}

export interface LowerMirDeps {
  readonly defs: LowerMirDefs;
  readonly typeOf: TypeOf;
  readonly signatureOf: SignatureOf;
  readonly fieldInitializerOf: (instance: BodyInstance) => Result<TirBody>;
  readonly nativeFieldOf?: (definition: DefId) => LibraryExportIdentity | null;
  readonly limits: LowerMirLimits;
  /** The query unit Pipeline runs this lowering for: the unit a refusal for the size limit is reported against. */
  readonly unit: UnitRef;
}

export interface InternalBodyInput {
  readonly instance: BodyInstance;
  readonly captures: readonly BodyCaptureRow[];
  readonly signature: SigId;
  readonly asynchronous: boolean;
  readonly classReceiver?: TirClassReceiver;
}

export type LowerToMir = (
  deps: LowerMirDeps,
  body: TirBody,
  internal: readonly InternalBodyInput[],
  provided: readonly number[],
) => Result<MirBody>;
