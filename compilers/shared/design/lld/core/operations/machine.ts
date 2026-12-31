/** [lld]
 * Owns: Closed machine targets, action families and operand counts
 * Excludes: binding a source use
 */

import { design } from "../../design.js";
import { type BuiltIn } from "../../types/builtins/operations.js";
import { type owned, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { type OrderChoice, type OrderArgument } from "../../types/builtins/orders.js";
import type { Types } from "../../types/formation/formation.js";
import type { Kind } from "../../types/domains/domains.js";
import { type Carrier } from "../../types/rows/carrier.js";
import { type TypeId, type PassingMode } from "../../types/rows/type-rows.js";
import type { InstanceId } from "../storage/key.js";

class StorageMethod implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: StorageMethod): boolean {
        design();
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
        design();
    }
}

class InteriorMethod implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: InteriorMethod): boolean {
        design();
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
        design();
    }
}

export class Init implements ImplicitlyCopyable {}
export class Load implements ImplicitlyCopyable {
    readonly order: OrderArgument;

    constructor(order: OrderArgument) {
        design();
    }
}
export class Store implements ImplicitlyCopyable {
    readonly order: OrderArgument;

    constructor(order: OrderArgument) {
        design();
    }
}
export class Exchange implements ImplicitlyCopyable {
    readonly order: OrderArgument;

    constructor(order: OrderArgument) {
        design();
    }
}
export class CompareExchange implements ImplicitlyCopyable {
    readonly order: OrderArgument;
    readonly failure: OrderArgument;

    constructor(order: OrderArgument, failure: OrderArgument) {
        design();
    }
}
export class FetchAdd implements ImplicitlyCopyable {
    readonly order: OrderArgument;

    constructor(order: OrderArgument) {
        design();
    }
}
export type AtomicKind = Init | Load | Store | Exchange | CompareExchange | FetchAdd;

export function successOrder(action: Load | Store | Exchange | CompareExchange | FetchAdd): OrderArgument {
    design();
}

export class Atomic implements ImplicitlyCopyable {
    readonly action: AtomicKind;

    constructor(action: AtomicKind) {
        design();
    }

    /** [lld] The same atomic action, including each memory order or its unresolved type argument. Compare exchange has separate success and failure orders. */
    same(other: Atomic): boolean {
        design();
    }
}

class ListMethod implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: ListActionKind): boolean {
        design();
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
        design();
    }
}

export type ListActionKind = ListMethod | Resize;

export class ListAction implements ImplicitlyCopyable {
    readonly action: ListActionKind;

    constructor(action: ListActionKind) {
        design();
    }
}

class SliceMethod implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: SliceMethod): boolean {
        design();
    }
}

export type { SliceMethod };

export const slicePart = new SliceMethod("Part");
export const slicePartToChange = new SliceMethod("PartToChange");

export class SliceAction implements ImplicitlyCopyable {
    readonly action: SliceMethod;

    constructor(action: SliceMethod) {
        design();
    }
}

class ScalarMethod implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: ScalarMethod): boolean {
        design();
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
        design();
    }
}

class ErrorMethod implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: ErrorMethod): boolean {
        design();
    }
}

export type { ErrorMethod };

export const errorError = new ErrorMethod("Error");
export const errorNativeError = new ErrorMethod("NativeError");
export const errorMessage = new ErrorMethod("Message");

export class ErrorAction implements ImplicitlyCopyable {
    readonly action: ErrorMethod;

    constructor(action: ErrorMethod) {
        design();
    }
}

export class ReplaceValue implements ImplicitlyCopyable {
    readonly view: TypeId | null;

    constructor(view: TypeId | null) {
        design();
    }
}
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

    constructor(operation: owned<MachineOp>, type: TypeId) {
        design();
    }

    /** [lld]
     * The type filled by this input. Replacement uses the target type.
     * Push, insert and resize use the list element. Put and enclose use
     * the carrier element or the direct element type. All other inputs
     * give null. Indices include the receiver.
     */
    storedInput(types: Types, index: uint32): TypeId | null {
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
