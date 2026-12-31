import {
    type BuiltIn,
    builtWordInit,
    builtLoad,
    builtStore,
    builtCompareExchange,
    builtAtomicExchange,
    builtFetchAdd,
} from "../../types/builtins/operations.js";
import {
    move,
    type owned,
    Error as CompilerError,
    type ImplicitlyCopyable,
    is,
    type uint32,
} from "../../platform/core.js";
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
import type { Types } from "../../types/formation/formation.js";
import type { Kind } from "../../types/domains/domains.js";
import { carrierBlock, type Carrier, carrierUnsafeCell, carrierWord } from "../../types/rows/carrier.js";
import { type TypeId, type PassingMode, mutablePassing, readPassing } from "../../types/rows/type-rows.js";
import type { InstanceId } from "../storage/key.js";

// Each family has a closed action type. Type and order arguments are never operands.
class StorageMethod implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: StorageMethod): boolean {
        return this.label === other.label;
    }
}

export type { StorageMethod };

export const storageAllocate = new StorageMethod("Allocate");
export const storageCapacity = new StorageMethod("Capacity");
export const storagePut = new StorageMethod("Put");
export const storageRead = new StorageMethod("Read");
export const storageEdit = new StorageMethod("Edit");
export const storageTake = new StorageMethod("Take");
export const storageEnd = new StorageMethod("End");
export const storageTransfer = new StorageMethod("Transfer");
export const storageSlide = new StorageMethod("Slide");
export const storageFree = new StorageMethod("Free");

export class Storage implements ImplicitlyCopyable {
    readonly action: StorageMethod;

    constructor(action: StorageMethod) {
        this.action = action;
    }
}

class InteriorMethod implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: InteriorMethod): boolean {
        return this.label === other.label;
    }
}

export type { InteriorMethod };

export const interiorEnclose = new InteriorMethod("Enclose");
export const interiorOpen = new InteriorMethod("Open");
export const interiorExclusive = new InteriorMethod("Exclusive");
export const interiorAccess = new InteriorMethod("Access");
export const interiorInspect = new InteriorMethod("Inspect");

export class Interior implements ImplicitlyCopyable {
    readonly action: InteriorMethod;

    constructor(action: InteriorMethod) {
        this.action = action;
    }
}

export class Init implements ImplicitlyCopyable {}
export class Load implements ImplicitlyCopyable {
    readonly order: OrderArgument;

    constructor(order: OrderArgument) {
        this.order = order;
    }
}
export class Store implements ImplicitlyCopyable {
    readonly order: OrderArgument;

    constructor(order: OrderArgument) {
        this.order = order;
    }
}
export class Exchange implements ImplicitlyCopyable {
    readonly order: OrderArgument;

    constructor(order: OrderArgument) {
        this.order = order;
    }
}
export class CompareExchange implements ImplicitlyCopyable {
    readonly order: OrderArgument;
    readonly failure: OrderArgument;

    constructor(order: OrderArgument, failure: OrderArgument) {
        this.order = order;
        this.failure = failure;
    }
}
export class FetchAdd implements ImplicitlyCopyable {
    readonly order: OrderArgument;

    constructor(order: OrderArgument) {
        this.order = order;
    }
}
export type AtomicKind = Init | Load | Store | Exchange | CompareExchange | FetchAdd;

export function successOrder(action: Load | Store | Exchange | CompareExchange | FetchAdd): OrderArgument {
    if (is<Load>(action)) {
        return action.order;
    }
    if (is<Store>(action)) {
        return action.order;
    }
    if (is<Exchange>(action)) {
        return action.order;
    }
    if (is<CompareExchange>(action)) {
        return action.order;
    }
    return action.order;
}

function order(a: OrderArgument, b: OrderArgument): boolean {
    if (is<MemoryOrder>(a)) {
        return is<MemoryOrder>(b) && a.same(b);
    }
    return !is<MemoryOrder>(b) && a.same(b);
}

function atomic(a: AtomicKind, b: AtomicKind): boolean {
    if (is<Init>(a)) {
        return is<Init>(b);
    }
    if (is<Load>(a)) {
        return is<Load>(b) && order(a.order, b.order);
    }
    if (is<Store>(a)) {
        return is<Store>(b) && order(a.order, b.order);
    }
    if (is<Exchange>(a)) {
        return is<Exchange>(b) && order(a.order, b.order);
    }
    if (is<CompareExchange>(a)) {
        return is<CompareExchange>(b) && order(a.order, b.order) && order(a.failure, b.failure);
    }
    const add: FetchAdd = a;
    return is<FetchAdd>(b) && order(add.order, b.order);
}

export class Atomic implements ImplicitlyCopyable {
    readonly action: AtomicKind;

    constructor(action: AtomicKind) {
        this.action = action;
    }

    same(other: Atomic): boolean {
        return atomic(this.action, other.action);
    }
}

class ListMethod implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: ListActionKind): boolean {
        return !is<Resize>(other) && this.label === other.label;
    }
}

export type { ListMethod };

export const listLen = new ListMethod("Len");
export const listPush = new ListMethod("Push");
export const listInsert = new ListMethod("Insert");
export const listAppend = new ListMethod("Append");
export const listAppendOwned = new ListMethod("AppendOwned");
export const listPop = new ListMethod("Pop");
export const listRemove = new ListMethod("Remove");
export const listSwap = new ListMethod("Swap");
export const listClear = new ListMethod("Clear");
export const listReserve = new ListMethod("Reserve");

export class Resize implements ImplicitlyCopyable {
    readonly clone: InstanceId | null;

    constructor(clone: InstanceId | null) {
        this.clone = clone;
    }
}

export type ListActionKind = ListMethod | Resize;

export class ListAction implements ImplicitlyCopyable {
    readonly action: ListActionKind;

    constructor(action: ListActionKind) {
        this.action = action;
    }
}

class SliceMethod implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: SliceMethod): boolean {
        return this.label === other.label;
    }
}

export type { SliceMethod };

export const slicePart = new SliceMethod("Part");
export const slicePartToChange = new SliceMethod("PartToChange");

export class SliceAction implements ImplicitlyCopyable {
    readonly action: SliceMethod;

    constructor(action: SliceMethod) {
        this.action = action;
    }
}

class ScalarMethod implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: ScalarMethod): boolean {
        return this.label === other.label;
    }
}

export type { ScalarMethod };

export const scalarCharCode = new ScalarMethod("CharCode");
export const scalarCode8 = new ScalarMethod("Code8");
export const scalarCode16 = new ScalarMethod("Code16");
export const scalarFromCode = new ScalarMethod("FromCode");

export class ScalarUnit implements ImplicitlyCopyable {
    readonly action: ScalarMethod;

    constructor(action: ScalarMethod) {
        this.action = action;
    }
}

class ErrorMethod implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: ErrorMethod): boolean {
        return this.label === other.label;
    }
}

export type { ErrorMethod };

export const errorError = new ErrorMethod("Error");
export const errorNativeError = new ErrorMethod("NativeError");
export const errorMessage = new ErrorMethod("Message");

export class ErrorAction implements ImplicitlyCopyable {
    readonly action: ErrorMethod;

    constructor(action: ErrorMethod) {
        this.action = action;
    }
}

export class ReplaceValue implements ImplicitlyCopyable {
    readonly view: TypeId | null;

    constructor(view: TypeId | null) {
        this.view = view;
    }
}
export type MachineOp =
    Storage | Interior | Atomic | ListAction | SliceAction | ScalarUnit | ErrorAction | ReplaceValue;

// Direct failure after handoff. Release of a detached element has its own edge.
export function machineFails(operation: MachineOp, count: uint32): boolean {
    if (is<ScalarUnit>(operation)) {
        return !scalarCharCode.same(operation.action);
    }
    if (is<ListAction>(operation)) {
        return listRemove.same(operation.action) || listSwap.same(operation.action);
    }
    return is<SliceAction>(operation) && count > 1;
}

export function cloneOf(operation: MachineOp): InstanceId | null {
    if (!is<ListAction>(operation)) {
        return null;
    }
    const action = operation.action;
    return is<Resize>(action) ? action.clone : null;
}

export class MachineTarget implements ImplicitlyCopyable {
    readonly operation: MachineOp;
    readonly type: TypeId;

    constructor(operation: owned<MachineOp>, type: TypeId) {
        this.operation = move(operation);
        this.type = type;
    }

    storedInput(types: Types, index: uint32): TypeId | null {
        const operation = this.operation;
        if (is<ReplaceValue>(operation)) {
            return index === 1 ? this.type : null;
        }
        if (is<ListAction>(operation)) {
            const action = operation.action;
            const at: uint32 =
                is<Resize>(action) || listInsert.same(operation.action) ? 2 : listPush.same(operation.action) ? 1 : 0;
            return at !== 0 && index === at ? types.argument(this.type, 0) : null;
        }
        const put = is<Storage>(operation) && storagePut.same(operation.action) && index === 2;
        const enclose = is<Interior>(operation) && interiorEnclose.same(operation.action) && index === 0;
        if (!put && !enclose) {
            return null;
        }
        const carrier = types.carrier(this.type);
        return carrier === null ? this.type : carrier.element;
    }
}

export function projection(target: MachineTarget): PassingMode | null {
    const operation = target.operation;
    if (is<SliceAction>(operation)) {
        return slicePartToChange.same(operation.action) ? mutablePassing : readPassing;
    }
    if (is<Storage>(operation)) {
        if (storageRead.same(operation.action)) {
            return readPassing;
        }
        if (storageEdit.same(operation.action)) {
            return mutablePassing;
        }
    }
    if (is<Interior>(operation)) {
        if (interiorInspect.same(operation.action)) {
            return readPassing;
        }
        if (interiorAccess.same(operation.action) || interiorExclusive.same(operation.action)) {
            return mutablePassing;
        }
    }
    return null;
}

function atomicAction(op: BuiltIn, orders: OrderChoice | null): AtomicKind {
    if (op.same(builtWordInit) && orders === null) {
        return new Init();
    }
    if (orders === null) {
        throw new CompilerError("Missing atomic order");
    }
    const success = orders.success;
    const failure = orders.failure;
    if (failure !== null) {
        if (op.same(builtCompareExchange)) {
            return new CompareExchange(success, failure);
        }
        throw new CompilerError("Unexpected failure order");
    }
    if (op.same(builtLoad)) {
        return new Load(success);
    }
    if (op.same(builtStore)) {
        return new Store(success);
    }
    if (op.same(builtAtomicExchange)) {
        return new Exchange(success);
    }
    if (op.same(builtFetchAdd)) {
        return new FetchAdd(success);
    }
    throw new CompilerError("Expected a single-order Word operation");
}

export function wordTarget(op: BuiltIn, word: TypeId, orders: OrderChoice | null): MachineTarget {
    return new MachineTarget(new Atomic(atomicAction(op, orders)), word);
}

export function validWord(operation: Atomic, element: Kind, address: boolean): boolean {
    if (is<FetchAdd>(operation.action)) {
        return atomicInteger(element);
    }
    return atomicElement(element, address);
}

function validAtomic(operation: Atomic, count: uint32): boolean {
    const action = operation.action;
    if (is<Init>(action)) {
        return count === 1;
    }
    const order = successOrder(action);
    if (!is<MemoryOrder>(order)) {
        return false;
    }
    if (is<CompareExchange>(action)) {
        const failure = action.failure;
        return count === 3 && permitsUpdate(order) && is<MemoryOrder>(failure) && permitsLoad(failure);
    }
    if (is<Load>(action)) {
        return count === 1 && permitsLoad(order);
    }
    if (is<Store>(action)) {
        return count === 2 && permitsStore(order);
    }
    return count === 2 && permitsUpdate(order);
}

function storageInputs(action: StorageMethod): uint32 {
    if (storageTransfer.same(action)) {
        return 5;
    }
    if (storageSlide.same(action)) {
        return 4;
    }
    if (storagePut.same(action)) {
        return 3;
    }
    if (storageAllocate.same(action) || storageCapacity.same(action) || storageFree.same(action)) {
        return 1;
    }
    return 2;
}

function listInputs(action: ListActionKind): uint32 {
    if (listLen.same(action) || listPop.same(action) || listClear.same(action)) {
        return 1;
    }
    if (listPush.same(action) || listRemove.same(action) || listReserve.same(action)) {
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
    if (is<Storage>(operation)) {
        return carrier !== null && carrierBlock.same(carrier.kind) && count === storageInputs(operation.action);
    }
    if (is<Interior>(operation)) {
        return carrier !== null && carrierUnsafeCell.same(carrier.kind) && count === 1;
    }
    if (is<Atomic>(operation)) {
        return carrier !== null && carrierWord.same(carrier.kind) && validAtomic(operation, count);
    }
    if (carrier !== null) {
        return false;
    }
    if (is<ListAction>(operation)) {
        return count === listInputs(operation.action);
    }
    if (is<SliceAction>(operation)) {
        return count >= 1 && count <= 3;
    }
    return count === 1;
}
