import {
    type MachineTarget,
    Storage,
    type StorageMethod,
    storageAllocate,
    storageCapacity,
    storagePut,
    storageRead,
    storageEdit,
    storageTake,
    storageEnd,
    storageTransfer,
    storageSlide,
    Atomic,
    Init,
    Load,
    Store,
    Exchange,
    CompareExchange,
    FetchAdd,
    ListAction,
    type ListActionKind,
    listPush,
    listInsert,
    listAppend,
    listAppendOwned,
    listPop,
    listClear,
    listReserve,
    Resize,
    ScalarUnit,
    scalarCharCode,
    scalarCode8,
    scalarCode16,
    ErrorAction,
    errorError,
} from "@core/operations/machine";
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
} from "@types/domains/domains";
import { Error, is } from "@platform/core";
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
    machineInsertItem,
    machineLoadBit,
    machineLoadPlace,
    machineLoadWord,
    machinePopItem,
    machineProject,
    machinePushItem,
    machinePut,
    machineReplacePlace,
    machineReserveAdditional,
    machineReserveItems,
    machineSlide,
    machineStorePlace,
    machineStoreWord,
    machineTake,
    machineTransfer,
    runtimeAddByte,
    runtimeAppendAll,
    runtimeAppendBytes,
    runtimeClearBytes,
    runtimeCreateAtomic,
    runtimeFailure,
    runtimeInsertByte,
    runtimePopByte,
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

function storage(action: StorageMethod): RuntimeFunction {
    if (storageAllocate.same(action)) {
        return machineAllocate;
    }
    if (storageCapacity.same(action)) {
        return machineCapacity;
    }
    if (storagePut.same(action)) {
        return machinePut;
    }
    if (storageRead.same(action) || storageEdit.same(action)) {
        return machineProject;
    }
    if (storageTake.same(action)) {
        return machineTake;
    }
    if (storageEnd.same(action)) {
        return machineEnd;
    }
    if (storageTransfer.same(action)) {
        return machineTransfer;
    }
    if (storageSlide.same(action)) {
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
    const action = operation.action;
    if (is<Init>(action)) {
        if (!crosses) {
            throw new Error("A local word has no initialization helper");
        }
        return runtimeCreateAtomic;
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

function sequence(action: ListActionKind, packed: boolean): RuntimeFunction {
    if (listPush.same(action)) {
        return packed ? runtimeAddByte : machinePushItem;
    }
    if (listInsert.same(action)) {
        return packed ? runtimeInsertByte : machineInsertItem;
    }
    if (listAppend.same(action) || listAppendOwned.same(action)) {
        return packed ? runtimeAppendBytes : runtimeAppendAll;
    }
    if (listPop.same(action)) {
        return packed ? runtimePopByte : machinePopItem;
    }
    if (listClear.same(action)) {
        return packed ? runtimeClearBytes : machineClearItems;
    }
    if (listReserve.same(action)) {
        return packed ? machineReserveAdditional : machineReserveItems;
    }
    if (is<Resize>(action)) {
        return packed ? runtimeResizeBytes : runtimeResizeList;
    }
    throw new Error("A direct list action has no helper");
}

// Use shared backing for a crossing word and packed backing for a byte list.
export function instruction(target: MachineTarget, kind: Kind, specialized: boolean): RuntimeFunction {
    const op = target.operation;
    if (is<Storage>(op)) {
        return storage(op.action);
    }
    if (is<Atomic>(op)) {
        return word(op, kind, specialized);
    }
    if (is<ListAction>(op)) {
        return sequence(op.action, specialized);
    }
    if (is<ScalarUnit>(op) && !scalarCharCode.same(op.action)) {
        if (scalarCode8.same(op.action)) {
            return machineCode8;
        }
        if (scalarCode16.same(op.action)) {
            return machineCode16;
        }
        return machineCharacter;
    }
    if (is<ErrorAction>(op) && errorError.same(op.action)) {
        return runtimeFailure;
    }
    throw new Error("Expected a machine operation with a linked helper");
}
