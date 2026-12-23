import { type BuiltIn, builtAdd, builtAtomic, builtClear, builtCount, builtErrorText, BuiltInTarget, builtLoad, builtLock, builtMutex, builtPop, builtRemove,
    builtReserve, builtResize, builtShared, builtStore, builtUpgrade, builtWeaken, Call } from "../core/call.js";
import { Origin, roleWritten } from "../core/origin.js";
import type { Taken } from "../core/place.js";
import type { SlotId } from "../core/slot.js";
import { Error, type mut } from "../platform/core.js";
import type { List } from "../platform/list.js";
import { addToList, clearList, countList, createAtomic, createMutex, createShared, loadAtomic, lockMutex, popFromList, readMessage, removeFromList,
    reserveList, resizeList, type ResourceCall, type ResourceOperation, storeAtomic, type TypedExpression, upgradeWeak, weakenShared } from "../typing/expressions.js";
import { argumentsOf } from "./calls.js";
import type { Frame } from "./frame.js";
import { resultOfExpression } from "./values.js";

function builtIn(operation: ResourceOperation): BuiltIn {
    if (operation.same(createShared)) return builtShared;
    if (operation.same(createMutex)) return builtMutex;
    if (operation.same(createAtomic)) return builtAtomic;
    if (operation.same(weakenShared)) return builtWeaken;
    if (operation.same(upgradeWeak)) return builtUpgrade;
    if (operation.same(loadAtomic)) return builtLoad;
    if (operation.same(storeAtomic)) return builtStore;
    if (operation.same(lockMutex)) return builtLock;
    if (operation.same(readMessage)) return builtErrorText;
    if (operation.same(countList)) return builtCount;
    if (operation.same(addToList)) return builtAdd;
    if (operation.same(popFromList)) return builtPop;
    if (operation.same(removeFromList)) return builtRemove;
    if (operation.same(clearList)) return builtClear;
    if (operation.same(reserveList)) return builtReserve;
    if (operation.same(resizeList)) return builtResize;
    throw new Error("Unknown operation of a resource");
}

export function operate(frame: mut<Frame>, row: TypedExpression, call: ResourceCall, values: mut<List<Taken | null>>): SlotId | null {
    const run = argumentsOf(frame, call.count, values);
    if (run === null) return null;
    const result = resultOfExpression(frame, row.type);
    const target = new BuiltInTarget(builtIn(call.operation), call.type);
    frame.emit(new Origin(row.node, roleWritten), new Call(result, target, run));
    return result;
}
