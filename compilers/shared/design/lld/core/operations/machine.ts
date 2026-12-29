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

class StorageKind implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: StorageKind): boolean {
        design();
    }
}

export type { StorageKind };

export const storageAllocate = new StorageKind("Allocate");
export const storageCapacity = new StorageKind("Capacity");
export const storagePut = new StorageKind("Put");
export const storageRead = new StorageKind("Read");
export const storageEdit = new StorageKind("Edit");
export const storageTake = new StorageKind("Take");
export const storageEnd = new StorageKind("End");
export const storageTransfer = new StorageKind("Transfer");
export const storageSlide = new StorageKind("Slide");
export const storageFree = new StorageKind("Free");

export class Storage implements ImplicitlyCopyable {
    readonly action: StorageKind;

    constructor(action: StorageKind) {
        design();
    }
}

class InteriorKind implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: InteriorKind): boolean {
        design();
    }
}

export type { InteriorKind };

export const interiorEnclose = new InteriorKind("Enclose");
export const interiorOpen = new InteriorKind("Open");
export const interiorExclusive = new InteriorKind("Exclusive");
export const interiorAccess = new InteriorKind("Access");
export const interiorInspect = new InteriorKind("Inspect");

export class Interior implements ImplicitlyCopyable {
    readonly action: InteriorKind;

    constructor(action: InteriorKind) {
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

class SliceActionKind implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: SliceActionKind): boolean {
        design();
    }
}

export type { SliceActionKind };

export const slicePart = new SliceActionKind("Part");
export const slicePartToChange = new SliceActionKind("PartToChange");

export class SliceAction implements ImplicitlyCopyable {
    readonly action: SliceActionKind;

    constructor(action: SliceActionKind) {
        design();
    }
}

class ScalarUnitKind implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: ScalarUnitKind): boolean {
        design();
    }
}

export type { ScalarUnitKind };

export const scalarCharCode = new ScalarUnitKind("CharCode");
export const scalarCode8 = new ScalarUnitKind("Code8");
export const scalarCode16 = new ScalarUnitKind("Code16");
export const scalarFromCode = new ScalarUnitKind("FromCode");

export class ScalarUnit implements ImplicitlyCopyable {
    readonly action: ScalarUnitKind;

    constructor(action: ScalarUnitKind) {
        design();
    }
}

class ErrorActionKind implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: ErrorActionKind): boolean {
        design();
    }
}

export type { ErrorActionKind };

export const errorError = new ErrorActionKind("Error");
export const errorNativeError = new ErrorActionKind("NativeError");
export const errorMessage = new ErrorActionKind("Message");

export class ErrorAction implements ImplicitlyCopyable {
    readonly action: ErrorActionKind;

    constructor(action: ErrorActionKind) {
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

    constructor(operation: MachineOp, type: TypeId) {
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
