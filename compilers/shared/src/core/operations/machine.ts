import {
    type BuiltIn,
    builtWordInit,
    builtLoad,
    builtStore,
    builtCompareExchange,
    builtAtomicExchange,
    builtFetchAdd,
} from "../../types/builtins/operations.js";
import { Error as CompilerError, type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import {
    type OrderChoice,
    type OrderArgument,
    MemoryOrder,
    atomicElement,
    atomicInteger,
    permitsLoad,
    permitsStore,
    permitsUpdate,
} from "../../types/builtins/orders.js";
import type { Kind } from "../../types/domains/domains.js";
import { Block, type Carrier, UnsafeCell, Word } from "../../types/rows/carrier.js";
import { type TypeId, type PassingMode, mutablePassing, readPassing } from "../../types/rows/type-rows.js";
import type { InstanceId } from "../storage/key.js";

// Each family has a closed action type. Type and order arguments are never operands.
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
        this.action = action;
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
        this.action = action;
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
        this.action = action;
        this.order = order;
        this.failure = failure;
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
        this.action = action;
        this.clone = clone;
    }
}

export class Part implements ImplicitlyCopyable {}
export class PartToChange implements ImplicitlyCopyable {}
export type SliceActionKind = Part | PartToChange;

export class SliceAction implements ImplicitlyCopyable {
    readonly action: SliceActionKind;

    constructor(action: SliceActionKind) {
        this.action = action;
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
        this.action = action;
    }
}

export class Error implements ImplicitlyCopyable {}
export class NativeError implements ImplicitlyCopyable {}
export class Message implements ImplicitlyCopyable {}
export type ErrorActionKind = Error | NativeError | Message;

export class ErrorAction implements ImplicitlyCopyable {
    readonly action: ErrorActionKind;

    constructor(action: ErrorActionKind) {
        this.action = action;
    }
}

export class ReplaceValue implements ImplicitlyCopyable {}
export type MachineOp =
    Storage | Interior | Atomic | ListAction | SliceAction | ScalarUnit | ErrorAction | ReplaceValue;

// Direct failure after handoff. Release of a detached element has its own edge.
export function machineFails(operation: MachineOp, count: uint32): boolean {
    if (is<ScalarUnit>(operation)) {
        return !is<CharCode>(operation.action);
    }
    if (is<ListAction>(operation)) {
        return is<Remove | Swap>(operation.action);
    }
    return is<SliceAction>(operation) && count > 1;
}

export function cloneOf(operation: MachineOp): InstanceId | null {
    return is<ListAction>(operation) ? operation.clone : null;
}

export class MachineTarget implements ImplicitlyCopyable {
    readonly operation: MachineOp;
    readonly type: TypeId;
    readonly view: TypeId | null;

    constructor(operation: MachineOp, type: TypeId, view: TypeId | null) {
        this.operation = operation;
        this.type = type;
        this.view = view;
    }
}

export function projection(target: MachineTarget): PassingMode | null {
    const operation = target.operation;
    if (is<SliceAction>(operation)) {
        return is<PartToChange>(operation.action) ? mutablePassing : readPassing;
    }
    if (is<Storage>(operation)) {
        if (is<Read>(operation.action)) {
            return readPassing;
        }
        if (is<Edit>(operation.action)) {
            return mutablePassing;
        }
    }
    if (is<Interior>(operation)) {
        if (is<Inspect>(operation.action)) {
            return readPassing;
        }
        if (is<Access | Exclusive>(operation.action)) {
            return mutablePassing;
        }
    }
    return null;
}

function atomicAction(op: BuiltIn): AtomicKind {
    if (op.same(builtWordInit)) {
        return new Init();
    }
    if (op.same(builtLoad)) {
        return new Load();
    }
    if (op.same(builtStore)) {
        return new Store();
    }
    if (op.same(builtAtomicExchange)) {
        return new Exchange();
    }
    if (op.same(builtCompareExchange)) {
        return new CompareExchange();
    }
    if (op.same(builtFetchAdd)) {
        return new FetchAdd();
    }
    throw new CompilerError("Expected a Word operation");
}

export function wordTarget(op: BuiltIn, word: TypeId, orders: OrderChoice | null): MachineTarget {
    const success = orders === null ? null : orders.success;
    const failure = orders === null ? null : orders.failure;
    return new MachineTarget(new Atomic(atomicAction(op), success, failure), word, null);
}

export function validWord(operation: Atomic, element: Kind, address: boolean): boolean {
    if (is<FetchAdd>(operation.action)) {
        return atomicInteger(element);
    }
    return atomicElement(element, address);
}

function validAtomic(operation: Atomic, count: uint32): boolean {
    const action = operation.action;
    const order = operation.order;
    const failure = operation.failure;
    if (is<Init>(action)) {
        return count === 1 && order === null && failure === null;
    }
    if (!is<MemoryOrder>(order) || (failure !== null && !is<MemoryOrder>(failure))) {
        return false;
    }
    if (is<CompareExchange>(action)) {
        return count === 3 && permitsUpdate(order) && failure !== null && permitsLoad(failure);
    }
    if (failure !== null) {
        return false;
    }
    if (is<Load>(action)) {
        return count === 1 && permitsLoad(order);
    }
    if (is<Store>(action)) {
        return count === 2 && permitsStore(order);
    }
    return count === 2 && permitsUpdate(order);
}

function storageInputs(action: StorageKind): uint32 {
    if (is<Transfer>(action)) {
        return 5;
    }
    if (is<Slide>(action)) {
        return 4;
    }
    if (is<Put>(action)) {
        return 3;
    }
    if (is<Allocate>(action) || is<Capacity>(action) || is<Free>(action)) {
        return 1;
    }
    return 2;
}

function listInputs(action: ListActionKind): uint32 {
    if (is<Len>(action) || is<Pop>(action) || is<Clear>(action)) {
        return 1;
    }
    if (is<Push>(action) || is<Remove>(action) || is<Reserve>(action)) {
        return 2;
    }
    return 3;
}

// Supply the carrier at target.type, or null for any other type. The linked
// declaration supplies operand types, modes and result, including the clone signature.
export function validMachineShape(target: MachineTarget, carrier: Carrier | null, count: uint32): boolean {
    const operation = target.operation;
    if (is<ReplaceValue>(operation)) {
        return count === 2;
    }
    if (target.view !== null) {
        return false;
    }
    if (is<Storage>(operation)) {
        return carrier !== null && is<Block>(carrier.kind) && count === storageInputs(operation.action);
    }
    if (is<Interior>(operation)) {
        return carrier !== null && is<UnsafeCell>(carrier.kind) && count === 1;
    }
    if (is<Atomic>(operation)) {
        return carrier !== null && is<Word>(carrier.kind) && validAtomic(operation, count);
    }
    if (carrier !== null) {
        return false;
    }
    if (is<ListAction>(operation)) {
        return (operation.clone === null || is<Resize>(operation.action)) && count === listInputs(operation.action);
    }
    if (is<SliceAction>(operation)) {
        return count >= 1 && count <= 3;
    }
    return count === 1;
}
