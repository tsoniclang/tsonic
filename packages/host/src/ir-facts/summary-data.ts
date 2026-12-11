import type { BoundProducerId, DefId, OpenBoundaryId, OriginsId, ProjectionPathId, SigId, ValueContextId } from "../ids/contract.js";
import type { ErrorValue, UnitRef } from "../diag/contract.js";
import type { SummaryCallback } from "../snapshot/contract.js";
import type { OpenBoundaryRef, RelationalArena } from "./arena-data.js";
import type { InitializationTable, SummaryPosition } from "./initialization-data.js";
import type { BoundProducerRef, ParameterSlot, RelationalSite, SummaryKey } from "./relations-data.js";

export interface SummaryAnswer {
  readonly value: Summary | ErrorValue;
  readonly unit: UnitRef;
}

export type EscapeTarget =
  | { readonly kind: "return" | "throw" }
  | { readonly kind: "shared"; readonly definition: DefId; readonly path: ProjectionPathId | null }
  | { readonly kind: "parameter"; readonly index: number; readonly path: ProjectionPathId | null }
  | { readonly kind: "receiver"; readonly path: ProjectionPathId | null }
  | { readonly kind: "capture"; readonly index: number; readonly path: ProjectionPathId | null }
  | { readonly kind: "callback" | "suspension"; readonly at: RelationalSite }
  | { readonly kind: "external"; readonly boundary: OpenBoundaryId };


export type EffectPaths =
  | { readonly kind: "complete"; readonly paths: readonly ProjectionPathId[] }
  | { readonly kind: "open"; readonly paths: readonly ProjectionPathId[];
      readonly boundaries: readonly [OpenBoundaryId, ...OpenBoundaryId[]] };

export interface ParameterEffect {
  readonly slot: ParameterSlot;
  readonly reads: EffectPaths;
  readonly writes: EffectPaths;
}

export interface CaptureEffect {
  readonly index: number;
  readonly reads: EffectPaths;
  readonly writes: EffectPaths;
}

export interface SummaryWrite {
  readonly target: number;
  readonly value: OriginsId;
}

export interface SummaryCompletion {
  readonly concurrentWrites: readonly SummaryWrite[];
  readonly contentsOnReturn: readonly SummaryWrite[];
  readonly contentsOnUnwind: readonly SummaryWrite[];
  readonly returns: boolean;
  readonly unwinds: boolean;
  readonly initialization: InitializationTable;
}

export type CallbackExchange = { readonly subject: BoundProducerRef } & (
  | { readonly kind: "known"; readonly at: SummaryPosition; readonly signature: SigId; readonly provided: number;
      readonly context: ValueContextId; readonly result: OriginsId; readonly thrown: OriginsId;
      readonly handle: BoundProducerRef | null; readonly timing: "synchronous" | "deferred";
      readonly shared: readonly SummaryWrite[] }
  | { readonly kind: "unknown"; readonly boundary: OpenBoundaryRef;
      readonly signatures: readonly [SigId, ...SigId[]]; readonly constraint: SummaryCallback | null;
      readonly invocationOnly: boolean }
);

export interface SummaryCompletionCell {
  readonly kind: "cell";
  readonly exit: "return" | "unwind";
  readonly value: OriginsId;
  readonly cell: number;
  readonly path: ProjectionPathId | null;
}

export type ClassFieldDefault = "absent" | OriginsId;

export type SummaryCompletionValue = SummaryCompletionCell | {
  readonly kind: "class-default";
  readonly exit: "return" | "unwind";
  readonly value: OriginsId;
  readonly baseline: ClassFieldDefault;
};

export interface SummaryRetention {
  readonly source: BoundProducerId;
  readonly at: SummaryPosition;
  readonly into: EscapeTarget;
}


export interface SummaryRelations extends SummaryCompletion {
  readonly callbacks: readonly CallbackExchange[];
  readonly completionValues: readonly SummaryCompletionValue[];
}

export interface Summary extends SummaryRelations {
  readonly key: SummaryKey;
  readonly signature: SigId;
  readonly arena: RelationalArena;
  readonly parameters: readonly ParameterEffect[];
  readonly captures: readonly CaptureEffect[];
  readonly result: OriginsId;
  readonly thrown: OriginsId;
  readonly writes: readonly SummaryWrite[];
  readonly retention: readonly SummaryRetention[];
  readonly suspends: boolean;
  readonly bindingDependent: boolean;
}
