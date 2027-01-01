/** [lld]
 * Owns: Alternatives for a task, an entry, a union transformation, a native field, a temporary or an adjustment.
 * Keep the operation independent of identifier spellings. Diagnose an unsupported external convention in the adapter.
 * Distinguish viewing a borrowed String inside Option from lending a stored Option of owned strings.
 * Excludes: Text from the source program, runtime dispatch and interpretation of descriptor strings.
 */
import type { ImplicitlyCopyable } from "@platform/core";

export class RetainTask implements ImplicitlyCopyable {}
export class StartTask implements ImplicitlyCopyable {}
export class DetachTask implements ImplicitlyCopyable {}
export type LaunchAction = RetainTask | StartTask | DetachTask;

export class ValueGate implements ImplicitlyCopyable {}
export class LoanGate implements ImplicitlyCopyable {}
export class BoundGate implements ImplicitlyCopyable {}
export class OptionalGate implements ImplicitlyCopyable {}
export type GateMode = ValueGate | LoanGate | BoundGate | OptionalGate;

export class SameArm implements ImplicitlyCopyable {}
export class OwnTextArm implements ImplicitlyCopyable {}
export class ReadArm implements ImplicitlyCopyable {}
export class CloneArm implements ImplicitlyCopyable {}
export class ReboxArm implements ImplicitlyCopyable {}
export class BorrowBlockArm implements ImplicitlyCopyable {}
export type ArmAction = SameArm | OwnTextArm | ReadArm | CloneArm | ReboxArm | BorrowBlockArm;

export class ReadConstant implements ImplicitlyCopyable {}
export class ForeignCall implements ImplicitlyCopyable {}
export class StoreField implements ImplicitlyCopyable {}
export class BorrowField implements ImplicitlyCopyable {}
export class CopyField implements ImplicitlyCopyable {}
export type ForeignAccess = ReadConstant | ForeignCall | StoreField | BorrowField | CopyField;

export class PartHome implements ImplicitlyCopyable {}
export class LocalHome implements ImplicitlyCopyable {}
export class LiveHome implements ImplicitlyCopyable {}
export class EnvironmentHome implements ImplicitlyCopyable {}
export class ArgumentHome implements ImplicitlyCopyable {}
export class MutableHome implements ImplicitlyCopyable {}
export type TemporaryRole = PartHome | LocalHome | LiveHome | EnvironmentHome | ArgumentHome | MutableHome;

export class BorrowExecutor implements ImplicitlyCopyable {}
export class OwnExecutor implements ImplicitlyCopyable {}
export class TextSlice implements ImplicitlyCopyable {}
export class EmptyArrayValue implements ImplicitlyCopyable {}
export class ReadAddress implements ImplicitlyCopyable {}
export class CloneOption implements ImplicitlyCopyable {}
export class ViewTextOption implements ImplicitlyCopyable {}
export class LendTextOption implements ImplicitlyCopyable {}
export class OwnTextOption implements ImplicitlyCopyable {}
export class LendOption implements ImplicitlyCopyable {}
export class BoxOption implements ImplicitlyCopyable {}
export class CopyOption implements ImplicitlyCopyable {}
export class OwnText implements ImplicitlyCopyable {}
export class TakeCow implements ImplicitlyCopyable {}
export class DirectField implements ImplicitlyCopyable {}
export class UnsignedSize implements ImplicitlyCopyable {}
export class SignedSize implements ImplicitlyCopyable {}
export type FieldStorage = DirectField | UnsignedSize | SignedSize | RawResult | RawConstant;

export class RawOutput implements ImplicitlyCopyable {}
export class RawResult implements ImplicitlyCopyable {}
export class RawConstant implements ImplicitlyCopyable {}
export class RawRead implements ImplicitlyCopyable {}
export class RawWrite implements ImplicitlyCopyable {}
export class RawString implements ImplicitlyCopyable {}
export class RawConst implements ImplicitlyCopyable {}
export class RawStore implements ImplicitlyCopyable {}
export class RawStoreConst implements ImplicitlyCopyable {}
export type Adjustment =
    | BorrowExecutor
    | OwnExecutor
    | TextSlice
    | EmptyArrayValue
    | ReadAddress
    | CloneOption
    | ViewTextOption
    | LendTextOption
    | OwnTextOption
    | LendOption
    | BoxOption
    | CopyOption
    | OwnText
    | TakeCow
    | RawOutput
    | RawResult
    | RawConstant
    | RawRead
    | RawWrite
    | RawString
    | RawConst
    | RawStore
    | RawStoreConst;
