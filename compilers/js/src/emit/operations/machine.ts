import {
    type MachineTarget,
    validMachineShape,
    validWord,
    Storage,
    type StorageKind,
    Allocate,
    Capacity,
    Put,
    Read,
    Edit,
    Take,
    End,
    Transfer,
    Slide,
    Interior,
    Enclose,
    Open,
    Atomic,
    Init,
    Load,
    Store,
    Exchange,
    CompareExchange,
    FetchAdd,
    ListAction,
    type ListActionKind,
    Len,
    Push,
    Insert,
    Append,
    AppendOwned,
    Pop,
    Remove,
    Swap,
    Clear,
    Reserve,
    SliceAction,
    ScalarUnit,
    CharCode,
    Code8,
    Code16,
    ErrorAction,
    NativeError,
} from "@core/operations/machine";
import type { Carrier } from "@types/rows/carrier";
import {
    type Kind,
    kindBoolean,
    kindInt8,
    kindUInt8,
    kindInt16,
    kindUInt16,
    kindInt32,
    kindUInt32,
    kindInt64,
    kindUInt64,
    kindFloat32,
    kindFloat64,
    kindSlice,
} from "@types/domains/domains";
import { Error, is, type uint32 } from "@platform/core";
import {
    type RuntimeFunction,
    machineAddI16,
    machineAddI32,
    machineAddI64,
    machineAddI8,
    machineAddU16,
    machineAddU32,
    machineAddU64,
    machineAddU8,
    machineAddWord,
    machineAllocate,
    machineCapacity,
    machineCharacter,
    machineClearItems,
    machineCode16,
    machineCode8,
    machineCompareBit,
    machineComparePlace,
    machineCompareWord,
    machineEnd,
    machineExchangeBit,
    machineExchangeWord,
    machineFree,
    machineInline,
    machineInsertItem,
    machineLengthOf,
    machineLiveCount,
    machineLoadBit,
    machineLoadPlace,
    machineLoadWord,
    machinePopItem,
    machineProject,
    machineProjectPlace,
    machinePushItem,
    machinePut,
    machineRemoveItem,
    machineReplacePlace,
    machineReserveAdditional,
    machineReserveItems,
    machineSlide,
    machineStorePlace,
    machineStoreWord,
    machineSubrange,
    machineTake,
    machineTransfer,
    runtimeAddByte,
    runtimeAppendAll,
    runtimeAppendBytes,
    runtimeClearBytes,
    runtimeCreateAtomic,
    runtimeErrorFrom,
    runtimeExchange,
    runtimeFailure,
    runtimeInsertByte,
    runtimePopByte,
    runtimeRemoveByte,
    runtimeResizeBytes,
    runtimeResizeList,
} from "../../runtime/catalog.js";

// A packed block stores only values whose representation agrees with its
// element domain. Boolean slots remain actual booleans on ordinary reads.
export function arrayKind(kind: Kind): string {
    if (kind.same(kindInt8)) {
        return "Int8Array";
    }
    if (kind.same(kindUInt8)) {
        return "Uint8Array";
    }
    if (kind.same(kindInt16)) {
        return "Int16Array";
    }
    if (kind.same(kindUInt16)) {
        return "Uint16Array";
    }
    if (kind.same(kindInt32)) {
        return "Int32Array";
    }
    if (kind.same(kindUInt32)) {
        return "Uint32Array";
    }
    if (kind.same(kindInt64)) {
        return "BigInt64Array";
    }
    if (kind.same(kindUInt64)) {
        return "BigUint64Array";
    }
    if (kind.same(kindFloat32)) {
        return "Float32Array";
    }
    if (kind.same(kindFloat64)) {
        return "Float64Array";
    }
    return "Array";
}

function storage(action: StorageKind): RuntimeFunction {
    if (is<Allocate>(action)) {
        return machineAllocate;
    }
    if (is<Capacity>(action)) {
        return machineCapacity;
    }
    if (is<Put>(action)) {
        return machinePut;
    }
    if (is<Read>(action) || is<Edit>(action)) {
        return machineProject;
    }
    if (is<Take>(action)) {
        return machineTake;
    }
    if (is<End>(action)) {
        return machineEnd;
    }
    if (is<Transfer>(action)) {
        return machineTransfer;
    }
    if (is<Slide>(action)) {
        return machineSlide;
    }
    return machineFree;
}

function addition(kind: Kind): RuntimeFunction {
    if (kind.same(kindInt8)) {
        return machineAddI8;
    }
    if (kind.same(kindUInt8)) {
        return machineAddU8;
    }
    if (kind.same(kindInt16)) {
        return machineAddI16;
    }
    if (kind.same(kindUInt16)) {
        return machineAddU16;
    }
    if (kind.same(kindInt32)) {
        return machineAddI32;
    }
    if (kind.same(kindUInt32)) {
        return machineAddU32;
    }
    if (kind.same(kindInt64)) {
        return machineAddI64;
    }
    if (kind.same(kindUInt64)) {
        return machineAddU64;
    }
    throw new Error("Unsupported atomic integer width");
}

function word(operation: Atomic, kind: Kind, crosses: boolean): RuntimeFunction {
    if (!validWord(operation, kind, false)) {
        throw new Error("Unsupported JavaScript word element");
    }
    const action = operation.action;
    if (is<Init>(action)) {
        return crosses ? runtimeCreateAtomic : machineInline;
    }
    if (!crosses) {
        if (is<Load>(action)) {
            return machineLoadPlace;
        }
        if (is<Store>(action)) {
            return machineStorePlace;
        }
        if (is<Exchange>(action)) {
            return machineReplacePlace;
        }
        if (is<CompareExchange>(action)) {
            return machineComparePlace;
        }
        return addition(kind);
    }
    const bit = kind.same(kindBoolean);
    if (is<Load>(action)) {
        return bit ? machineLoadBit : machineLoadWord;
    }
    if (is<Store>(action)) {
        return machineStoreWord;
    }
    if (is<Exchange>(action)) {
        return bit ? machineExchangeBit : machineExchangeWord;
    }
    if (is<FetchAdd>(action)) {
        return machineAddWord;
    }
    return bit ? machineCompareBit : machineCompareWord;
}

export function sequence(action: ListActionKind, packed: boolean, slice: boolean): RuntimeFunction {
    if (is<Len>(action)) {
        return packed || slice ? machineLiveCount : machineLengthOf;
    }
    if (is<Swap>(action)) {
        return runtimeExchange;
    }
    if (is<Push>(action)) {
        return packed ? runtimeAddByte : machinePushItem;
    }
    if (is<Insert>(action)) {
        return packed ? runtimeInsertByte : machineInsertItem;
    }
    if (is<Append>(action) || is<AppendOwned>(action)) {
        return packed ? runtimeAppendBytes : runtimeAppendAll;
    }
    if (is<Pop>(action)) {
        return packed ? runtimePopByte : machinePopItem;
    }
    if (is<Remove>(action)) {
        return packed ? runtimeRemoveByte : machineRemoveItem;
    }
    if (is<Clear>(action)) {
        return packed ? runtimeClearBytes : machineClearItems;
    }
    if (is<Reserve>(action)) {
        return packed ? machineReserveAdditional : machineReserveItems;
    }
    return packed ? runtimeResizeBytes : runtimeResizeList;
}

// carrier comes from the same type table as target.type. The last argument
// selects shared backing for a Word and packed backing for a byte list.
export function instruction(
    target: MachineTarget,
    carrier: Carrier | null,
    kind: Kind,
    count: uint32,
    specialized: boolean,
): RuntimeFunction {
    if (!validMachineShape(target, carrier, count)) {
        throw new Error("Invalid machine call");
    }
    const op = target.operation;
    if (is<Storage>(op)) {
        return storage(op.action);
    }
    if (is<Interior>(op)) {
        return is<Enclose>(op.action) || is<Open>(op.action) ? machineInline : machineProjectPlace;
    }
    if (is<Atomic>(op)) {
        return word(op, kind, specialized);
    }
    if (is<ListAction>(op)) {
        return sequence(op.action, specialized, kind.same(kindSlice));
    }
    if (is<SliceAction>(op)) {
        return machineSubrange;
    }
    if (is<ScalarUnit>(op)) {
        if (is<CharCode>(op.action)) {
            return machineInline;
        }
        if (is<Code8>(op.action)) {
            return machineCode8;
        }
        if (is<Code16>(op.action)) {
            return machineCode16;
        }
        return machineCharacter;
    }
    if (is<ErrorAction>(op)) {
        return is<NativeError>(op.action) ? runtimeErrorFrom : runtimeFailure;
    }
    return machineReplacePlace;
}
