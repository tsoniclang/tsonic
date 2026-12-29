/** [lld]
 * Owns: Closed machine targets, action families and operand counts
 * Excludes: binding a source use
 */

import { design } from "../../design.js";
import { type BuiltIn } from "../../types/builtins/operations.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { type OrderChoice, type OrderArgument } from "../../types/builtins/orders.js";
import type { Kind } from "../../types/domains/domains.js";
import { type Carrier } from "../../types/rows/carrier.js";
import { type TypeId, type PassingMode } from "../../types/rows/type-rows.js";
import type { InstanceId } from "../storage/key.js";

export class Allocate implements ImplicitlyCopyable {}
export class Capacity implements ImplicitlyCopyable {}
export class Put implements ImplicitlyCopyable {}
export class Read implements ImplicitlyCopyable {}
export class Edit implements ImplicitlyCopyable {}
export class Take implements ImplicitlyCopyable {}
export class End implements ImplicitlyCopyable {}
export class Transfer implements ImplicitlyCopyable {}
export class Slide implements ImplicitlyCopyable {}
export class Free implements ImplicitlyCopyable {}
export type StorageKind = Allocate | Capacity | Put | Read | Edit | Take | End | Transfer | Slide | Free;

export class Storage implements ImplicitlyCopyable {
    readonly action: StorageKind;

    constructor(action: StorageKind) {
        design();
    }
}

export class Enclose implements ImplicitlyCopyable {}
export class Open implements ImplicitlyCopyable {}
export class Exclusive implements ImplicitlyCopyable {}
export class Access implements ImplicitlyCopyable {}
export class Inspect implements ImplicitlyCopyable {}
export type InteriorKind = Enclose | Open | Exclusive | Access | Inspect;

export class Interior implements ImplicitlyCopyable {
    readonly action: InteriorKind;

    constructor(action: InteriorKind) {
        design();
    }
}

export class Init implements ImplicitlyCopyable {}
export class Load implements ImplicitlyCopyable {}
export class Store implements ImplicitlyCopyable {}
export class Exchange implements ImplicitlyCopyable {}
export class CompareExchange implements ImplicitlyCopyable {}
export class FetchAdd implements ImplicitlyCopyable {}
export type AtomicKind = Init | Load | Store | Exchange | CompareExchange | FetchAdd;

export class Atomic implements ImplicitlyCopyable {
    readonly action: AtomicKind;
    readonly order: OrderArgument | null;
    readonly failure: OrderArgument | null;

    constructor(action: AtomicKind, order: OrderArgument | null, failure: OrderArgument | null) {
        design();
    }
}

export class Len implements ImplicitlyCopyable {}
export class Push implements ImplicitlyCopyable {}
export class Insert implements ImplicitlyCopyable {}
export class Append implements ImplicitlyCopyable {}
export class AppendOwned implements ImplicitlyCopyable {}
export class Pop implements ImplicitlyCopyable {}
export class Remove implements ImplicitlyCopyable {}
export class Swap implements ImplicitlyCopyable {}
export class Clear implements ImplicitlyCopyable {}
export class Reserve implements ImplicitlyCopyable {}
export class Resize implements ImplicitlyCopyable {}
export type ListActionKind =
    Len | Push | Insert | Append | AppendOwned | Pop | Remove | Swap | Clear | Reserve | Resize;

export class ListAction implements ImplicitlyCopyable {
    readonly action: ListActionKind;
    readonly clone: InstanceId | null;

    constructor(action: ListActionKind, clone: InstanceId | null) {
        design();
    }
}

export class Part implements ImplicitlyCopyable {}
export class PartToChange implements ImplicitlyCopyable {}
export type SliceActionKind = Part | PartToChange;

export class SliceAction implements ImplicitlyCopyable {
    readonly action: SliceActionKind;

    constructor(action: SliceActionKind) {
        design();
    }
}

export class CharCode implements ImplicitlyCopyable {}
export class Code8 implements ImplicitlyCopyable {}
export class Code16 implements ImplicitlyCopyable {}
export class FromCode implements ImplicitlyCopyable {}
export type ScalarUnitKind = CharCode | Code8 | Code16 | FromCode;

export class ScalarUnit implements ImplicitlyCopyable {
    readonly action: ScalarUnitKind;

    constructor(action: ScalarUnitKind) {
        design();
    }
}

export class Error implements ImplicitlyCopyable {}
export class NativeError implements ImplicitlyCopyable {}
export class Message implements ImplicitlyCopyable {}
export type ErrorActionKind = Error | NativeError | Message;

export class ErrorAction implements ImplicitlyCopyable {
    readonly action: ErrorActionKind;

    constructor(action: ErrorActionKind) {
        design();
    }
}

export class ReplaceValue implements ImplicitlyCopyable {}
export type MachineOp =
    Storage | Interior | Atomic | ListAction | SliceAction | ScalarUnit | ErrorAction | ReplaceValue;

export function machineFails(operation: MachineOp, count: uint32): boolean {
    design();
}

export function cloneOf(operation: MachineOp): InstanceId | null {
    design();
}

export class MachineTarget implements ImplicitlyCopyable {
    readonly operation: MachineOp;
    readonly type: TypeId;
    readonly view: TypeId | null;

    constructor(operation: MachineOp, type: TypeId, view: TypeId | null) {
        design();
    }
}

export function projection(target: MachineTarget): PassingMode | null {
    design();
}

export function wordTarget(op: BuiltIn, word: TypeId, orders: OrderChoice | null): MachineTarget {
    design();
}

export function validWord(operation: Atomic, element: Kind, address: boolean): boolean {
    design();
}

export function validMachineShape(target: MachineTarget, carrier: Carrier | null, count: uint32): boolean {
    design();
}
