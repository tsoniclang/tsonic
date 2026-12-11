import type { CallerRefusal, DataflowAccount } from "../dataflow/contract.js";
import type { BoundProducerId, OriginsId, ValueContextId } from "../ids/contract.js";
import type { Execution } from "../ir-types/contract.js";
import type {
  CallbackExchange, CaptureEffect, EscapeTarget, ParameterEffect, Summary, SummaryRetention, SummaryCompletionCell, SummaryCompletionValue,
} from "./summary-data.js";
import type { LogicalCellRef, LogicalCellRow } from "./cells-data.js";
import type { MirPoint, RelationalOwner, SummaryKey } from "./relations-data.js";
import type { OpenBoundaryRef, OriginsRef, RelationalArena } from "./arena-data.js";
import type { BoundInitializationCell, BoundInitializationEvent, BoundInitializationRow, InitializationEvent } from "./initialization-data.js";

export interface ValueEntryBinding {
  readonly formal: BoundProducerId;
  readonly actual: OriginsId;
}

export interface AppliedProducerValue {
  readonly callableReceiver?: AppliedOriginsValue;
  readonly at: { readonly execution: Execution; readonly point: MirPoint };
  readonly context: ValueContextId;
  readonly producer: { readonly owner: RelationalOwner; readonly producer: BoundProducerId };
}

export interface AppliedOriginsValue {
  readonly caller: readonly { readonly owner: RelationalOwner; readonly producer: BoundProducerId }[];
  readonly callee: readonly AppliedProducerValue[];
  readonly includesAbsence: boolean;
  readonly boundaries: readonly OpenBoundaryRef[];
}

export type AppliedSubject =
  | { readonly kind: "caller"; readonly value: OriginsRef }
  | { readonly kind: "callee"; readonly value: AppliedProducerValue };

export interface AppliedValues {
  readonly key: string;
  readonly origins: readonly AppliedOriginsValue[];
  readonly subjects: readonly AppliedSubject[];
}

export interface DiscardedCompletionCell {
  readonly kind: "discarded-completion";
  readonly exit: "return" | "unwind";
}

export interface BoundHeldProjection {
  readonly kind: "held-projection";
  readonly cell: LogicalCellRow;
}

export interface SummaryApplicationInput {
  readonly summary: Summary;
  readonly callee: SummaryKey;
  readonly at: { readonly execution: Execution; readonly point: MirPoint };
  readonly context: ValueContextId;
  readonly caller: RelationalArena;
  readonly entries: readonly ValueEntryBinding[];
  readonly cells: readonly (BoundInitializationCell | DiscardedCompletionCell | BoundHeldProjection)[];
  readonly events: readonly InitializationEvent[];
  readonly eventBindings: readonly BoundInitializationEvent[];
}

export interface SummaryApplicationLimits {
  readonly account: DataflowAccount;
  readonly maximumOriginAlternatives: number;
  readonly maximumConditionAlternatives: number;
  readonly originRefusal: CallerRefusal;
  readonly conditionRefusal: CallerRefusal;
}

export type AppliedCell =
  | { readonly kind: "written" }
  | DiscardedCompletionCell
  | BoundHeldProjection
  | { readonly kind: "located"; readonly targets: readonly [LogicalCellRef, ...LogicalCellRef[]]; readonly same: LogicalCellRef | null };

export interface AppliedWrite<Target = AppliedCell & { readonly kind: "located" }> {
  readonly target: Target;
  readonly value: AppliedOriginsValue;
}

export type AppliedExitWrite = AppliedWrite<BoundHeldProjection | (AppliedCell & { readonly kind: "located" })>;

export type AppliedCompletionValue =
  | { readonly kind: "cell"; readonly source: SummaryCompletionCell; readonly value: AppliedOriginsValue; readonly cell: AppliedCell }
  | { readonly kind: "class-default"; readonly source: Extract<SummaryCompletionValue, { readonly kind: "class-default" }>;
      readonly baseline: "absent" | AppliedOriginsValue };

export interface AppliedContext {
  readonly receiver: AppliedOriginsValue | null;
  readonly arguments: readonly ({ readonly kind: "provided"; readonly origins: AppliedOriginsValue } | { readonly kind: "omitted" })[];
  readonly captures: readonly ({ readonly index: number; readonly location: AppliedSubject;
    readonly cell: AppliedCell & { readonly kind: "located" } } |
    { readonly index: number; readonly origins: AppliedOriginsValue })[];
}

export type AppliedCallback = { readonly subject: AppliedSubject } & (
  | { readonly source: Extract<CallbackExchange, { readonly kind: "unknown" }>; readonly application: null }
  | { readonly source: Extract<CallbackExchange, { readonly kind: "known" }>; readonly application: {
    readonly context: AppliedContext;
    readonly result: AppliedOriginsValue;
    readonly thrown: AppliedOriginsValue;
    readonly handle: AppliedSubject | null;
    readonly shared: readonly AppliedWrite[];
  } }
);

export interface AppliedSummary {
  readonly source: Summary;
  readonly at: { readonly execution: Execution; readonly point: MirPoint };
  readonly context: ValueContextId;
  readonly cells: readonly AppliedCell[];
  readonly subjects: readonly AppliedSubject[];
  readonly events: readonly InitializationEvent[];
  readonly contexts: readonly AppliedContext[];
  readonly result: AppliedOriginsValue;
  readonly thrown: AppliedOriginsValue;
  readonly writes: readonly AppliedWrite[];
  readonly concurrentWrites: readonly AppliedWrite[];
  readonly contentsOnReturn: readonly AppliedExitWrite[];
  readonly contentsOnUnwind: readonly AppliedExitWrite[];
  readonly parameters: readonly { readonly source: ParameterEffect; readonly values: readonly AppliedSubject[] }[];
  readonly captures: readonly { readonly source: CaptureEffect; readonly values: readonly AppliedSubject[];
    readonly cells: readonly AppliedCell[] }[];
  readonly retention: readonly { readonly source: SummaryRetention; readonly value: AppliedSubject;
    readonly into: EscapeTarget }[];
  readonly callbacks: readonly AppliedCallback[];
  readonly initialization: readonly BoundInitializationRow[];
  readonly completionValues: readonly AppliedCompletionValue[];
}
