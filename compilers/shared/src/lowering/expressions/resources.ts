import type { InstanceId } from "../../core/storage/key.js";
import {
    Storage,
    Interior,
    Allocate,
    Capacity,
    Put,
    Read,
    Edit,
    Take,
    End,
    Transfer,
    Slide,
    Free,
    Enclose,
    Open,
    Exclusive,
    Access,
    Inspect,
    CharCode,
    Clear,
    Code8,
    Code16,
    FromCode,
    Insert,
    Len,
    ListAction,
    type ListActionKind,
    MachineTarget,
    ErrorAction,
    Message,
    wordTarget,
    Part,
    PartToChange,
    Pop,
    Push,
    Remove,
    ReplaceValue,
    Reserve,
    Resize,
    ScalarUnit,
    SliceAction,
    Swap,
} from "../../core/operations/machine.js";
import { Id } from "../../base/identity/id.js";
import { Call } from "../../core/operations/call.js";
import { Bound, through as inclusive } from "../../core/operations/compute.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { type Taken } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Error, is, type mut } from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import {
    builtBlockAllocate,
    builtBlockCapacity,
    builtBlockPut,
    builtBlockRead,
    builtBlockEdit,
    builtBlockTake,
    builtBlockEnd,
    builtBlockTransfer,
    builtBlockSlide,
    builtBlockFree,
    builtCellEnclose,
    builtCellOpen,
    builtCellExclusive,
    builtCellAccess,
    builtCellInspect,
    type BuiltIn,
    builtErrorText,
    builtAdd,
    builtClear,
    builtCount,
    builtExchange,
    builtPart,
    builtPartToChange,
    builtPop,
    builtRemove,
    builtReserve,
    builtResize,
    familyList,
    builtCharacter,
    builtCharCode,
    builtCode8,
    builtCode16,
    builtInsert,
} from "../../types/builtins/operations.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { ResourceCall, TypedExpression } from "../../typing/rows/expressions.js";
import { lengthOf } from "./arrays.js";
import { argumentsOf } from "../calls/calls.js";
import type { Frame } from "../frame/frame.js";
import { through } from "../places/places.js";
import { operand, resultOfExpression } from "../values/values.js";

// A new element can have each position up to the count. Nothing has been taken when this fails, so the value ends with the statement.
function admit(frame: mut<Frame>, row: TypedExpression, call: ResourceCall, values: List<Taken | null>): void {
    const count = rowCount(values);
    const list = rowAt(values, count - 3);
    const position = rowAt(values, count - 2);
    if (position === null || !is<Id<Slot>>(list)) {
        return;
    }
    const site = new Origin(row.node, roleWritten);
    const place = through(frame, list);
    const length = lengthOf(frame, row.node, place, call.type);
    const index = operand(frame, position);
    const limit = operand(frame, length);
    frame.emit(site, new Bound(index, limit, inclusive, true, false));
}

function listAction(op: BuiltIn): ListActionKind {
    if (op.same(builtCount)) {
        return new Len();
    }
    if (op.same(builtExchange)) {
        return new Swap();
    }
    if (op.same(builtAdd)) {
        return new Push();
    }
    if (op.same(builtInsert)) {
        return new Insert();
    }
    if (op.same(builtPop)) {
        return new Pop();
    }
    if (op.same(builtRemove)) {
        return new Remove();
    }
    if (op.same(builtClear)) {
        return new Clear();
    }
    if (op.same(builtResize)) {
        return new Resize();
    }
    if (op.same(builtReserve)) {
        return new Reserve();
    }
    throw new Error("Unknown operation of a list");
}

function carrierTarget(op: BuiltIn, type: TypeId): MachineTarget | null {
    if (op.same(builtBlockAllocate)) {
        return new MachineTarget(new Storage(new Allocate()), type, null);
    }
    if (op.same(builtBlockCapacity)) {
        return new MachineTarget(new Storage(new Capacity()), type, null);
    }
    if (op.same(builtBlockPut)) {
        return new MachineTarget(new Storage(new Put()), type, null);
    }
    if (op.same(builtBlockRead)) {
        return new MachineTarget(new Storage(new Read()), type, null);
    }
    if (op.same(builtBlockEdit)) {
        return new MachineTarget(new Storage(new Edit()), type, null);
    }
    if (op.same(builtBlockTake)) {
        return new MachineTarget(new Storage(new Take()), type, null);
    }
    if (op.same(builtBlockEnd)) {
        return new MachineTarget(new Storage(new End()), type, null);
    }
    if (op.same(builtBlockTransfer)) {
        return new MachineTarget(new Storage(new Transfer()), type, null);
    }
    if (op.same(builtBlockSlide)) {
        return new MachineTarget(new Storage(new Slide()), type, null);
    }
    if (op.same(builtBlockFree)) {
        return new MachineTarget(new Storage(new Free()), type, null);
    }
    if (op.same(builtCellEnclose)) {
        return new MachineTarget(new Interior(new Enclose()), type, null);
    }
    if (op.same(builtCellOpen)) {
        return new MachineTarget(new Interior(new Open()), type, null);
    }
    if (op.same(builtCellExclusive)) {
        return new MachineTarget(new Interior(new Exclusive()), type, null);
    }
    if (op.same(builtCellAccess)) {
        return new MachineTarget(new Interior(new Access()), type, null);
    }
    if (op.same(builtCellInspect)) {
        return new MachineTarget(new Interior(new Inspect()), type, null);
    }
    return null;
}

export function resourceTarget(call: ResourceCall, clone: InstanceId | null): MachineTarget {
    const op = call.operation;
    const direct = carrierTarget(op, call.type);
    if (direct !== null) {
        return direct;
    }
    if (op.same(builtCharacter)) {
        return new MachineTarget(new ScalarUnit(new FromCode()), call.type, null);
    }
    if (op.same(builtCharCode)) {
        return new MachineTarget(new ScalarUnit(new CharCode()), call.type, null);
    }
    if (op.same(builtCode8)) {
        return new MachineTarget(new ScalarUnit(new Code8()), call.type, null);
    }
    if (op.same(builtCode16)) {
        return new MachineTarget(new ScalarUnit(new Code16()), call.type, null);
    }
    const last = call.input;
    const view = last === null ? null : last.view;
    if (op.replaces()) {
        return new MachineTarget(new ReplaceValue(), call.type, view);
    }
    if (op.same(builtErrorText)) {
        return new MachineTarget(new ErrorAction(new Message()), call.type, null);
    }
    if (op.same(builtPart)) {
        return new MachineTarget(new SliceAction(new Part()), call.type, null);
    }
    if (op.same(builtPartToChange)) {
        return new MachineTarget(new SliceAction(new PartToChange()), call.type, null);
    }
    if (op.family.same(familyList)) {
        return new MachineTarget(new ListAction(listAction(op), clone), call.type, null);
    }
    return wordTarget(op, call.type, call.orders);
}

export function operate(
    frame: mut<Frame>,
    row: TypedExpression,
    call: ResourceCall,
    values: mut<List<Taken | null>>,
): SlotId | null {
    if (call.operation.same(builtInsert)) {
        admit(frame, row, call, values);
    }
    const run = argumentsOf(frame, call.count, values);
    if (run === null) {
        return null;
    }
    const mode = call.operation.resultMode();
    const result = resultOfExpression(frame, row.type, mode);
    const target = resourceTarget(call, call.operation.same(builtResize) ? frame.targets.resize(call.type) : null);
    frame.emit(new Origin(row.node, roleWritten), new Call(result, target, run));
    return result;
}
