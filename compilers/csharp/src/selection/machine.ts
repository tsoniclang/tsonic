// LLD 11. Select the physical operation once, before building the C# tree.
import {
    type MachineOp,
    ReplaceValue,
    Storage,
    storageAllocate,
    storageCapacity,
    storagePut,
    storageRead,
    storageEdit,
    storageTake,
    storageEnd,
    storageTransfer,
    storageSlide,
    Interior,
    interiorEnclose,
    interiorOpen,
    Atomic,
    Init,
    Load,
    Store,
    Exchange,
    CompareExchange,
    successOrder,
    ListAction,
    Resize,
    listLen,
    listPush,
    listInsert,
    listAppend,
    listAppendOwned,
    listPop,
    listRemove,
    listSwap,
    listClear,
    SliceAction,
    slicePart,
    ScalarUnit,
    scalarCharCode,
    scalarCode8,
    scalarCode16,
    ErrorAction,
    errorNativeError,
    errorMessage,
} from "@core/operations/machine";
import { sequential, MemoryOrder } from "@types/builtins/orders";
import { MachineMethod, IndexedMethod } from "../tree/operator.js";
import { Id } from "@base/identity/id";
import { rowAt, rowCount } from "@platform/list";
import { rolePointer } from "@source/facts";
import { carrierWord } from "@types/rows/carrier";
import type { TypeRow } from "@types/rows/type-rows";
import type { Shapes } from "../layout/size.js";
import { type Refusal, unsupported, siteOf } from "@program/targets/refusal";

export function indexedMethod(op: ListAction | SliceAction): IndexedMethod {
    if (is<SliceAction>(op)) {
        return new IndexedMethod(slicePart.same(op.action) ? "ReadPart" : "Part", null);
    }
    const action = op.action;
    if (is<Resize>(action)) {
        const clone = action.clone;
        return new IndexedMethod("ResizeFrom", clone === null ? null : clone.position);
    }
    if (listLen.same(action)) {
        return new IndexedMethod("Count", null);
    }
    if (listSwap.same(action)) {
        return new IndexedMethod("Exchange", null);
    }
    if (listPush.same(action)) {
        return new IndexedMethod("Add", null);
    }
    if (listInsert.same(action)) {
        return new IndexedMethod("Insert", null);
    }
    if (listAppend.same(action)) {
        return new IndexedMethod("Append", null);
    }
    if (listAppendOwned.same(action)) {
        return new IndexedMethod("AppendOwned", null);
    }
    if (listPop.same(action)) {
        return new IndexedMethod("Pop", null);
    }
    if (listRemove.same(action)) {
        return new IndexedMethod("Remove", null);
    }
    return new IndexedMethod(listClear.same(action) ? "Clear" : "Reserve", null);
}

function blockMethod(op: Storage): string {
    const action = op.action;
    if (storageAllocate.same(action)) {
        return "Create";
    }
    if (storageCapacity.same(action)) {
        return "Count";
    }
    if (storagePut.same(action)) {
        return "Put";
    }
    if (storageRead.same(action) || storageEdit.same(action)) {
        return "Element";
    }
    if (storageTake.same(action)) {
        return "Take";
    }
    if (storageEnd.same(action)) {
        return "End";
    }
    if (storageTransfer.same(action)) {
        return "Transfer";
    }
    if (storageSlide.same(action)) {
        return "Slide";
    }
    return "Free";
}

function wordMethod(op: Atomic): string {
    const action = op.action;
    if (is<Init>(action)) {
        return "Create";
    }
    const order = successOrder(action);
    if (!is<MemoryOrder>(order)) {
        throw new Error("Missing atomic order");
    }
    if (is<Load>(action)) {
        return order.same(sequential) ? "CompareRead" : "Read";
    }
    if (is<Store>(action)) {
        return order.same(sequential) ? "ExchangeStore" : "Write";
    }
    if (is<Exchange>(action)) {
        return "Exchange";
    }
    return is<CompareExchange>(action) ? "CompareExchange" : "FetchAdd";
}

export function machineMethod(op: MachineOp): MachineMethod {
    if (is<Storage>(op)) {
        return new MachineMethod("Block", blockMethod(op));
    }
    if (is<Interior>(op)) {
        return new MachineMethod(
            "Interior",
            interiorEnclose.same(op.action) ? "Create" : interiorOpen.same(op.action) ? "Open" : "Value",
        );
    }
    if (is<Atomic>(op)) {
        return new MachineMethod("Word", wordMethod(op));
    }
    if (is<ErrorAction>(op)) {
        return new MachineMethod(
            "ErrorValue",
            errorMessage.same(op.action) ? "Read" : errorNativeError.same(op.action) ? "Import" : "Create",
        );
    }
    if (is<ScalarUnit>(op)) {
        const action = op.action;
        return new MachineMethod(
            "Scalar",
            scalarCharCode.same(action)
                ? "CharCode"
                : scalarCode8.same(action)
                  ? "Code8"
                  : scalarCode16.same(action)
                    ? "Code16"
                    : "FromCode",
        );
    }
    if (is<ReplaceValue>(op)) {
        return new MachineMethod("Place", "Exchange");
    }
    throw new Error("Expected a machine instruction");
}

// All RawAddress<T> values share the representation chosen for this output.
export function unsupportedWord(shapes: Shapes): Refusal | null {
    if (shapes.table.addressed.origin.isEmpty()) {
        return null;
    }
    for (let i: uint32 = 0; i < rowCount(shapes.selected.facts.demand); i += 1) {
        const use = rowAt(shapes.selected.facts.demand, i);
        const type = use.subject;
        if (use.reason !== "Type" || !is<Id<TypeRow>>(type)) {
            continue;
        }
        const carrier = shapes.program.types.carrier(type);
        if (carrier === null || !carrierWord.same(carrier.kind)) {
            continue;
        }
        const element = shapes.program.classLayout(carrier.element);
        if (element !== null && rolePointer.same(element.form.runtime)) {
            return unsupported(
                "CSHARP",
                "atomic Word of a pointer with a managed owner. Use a plain native address or synchronize access to the owner explicitly.",
                siteOf(shapes.program, use.origin),
            );
        }
    }
    return null;
}
