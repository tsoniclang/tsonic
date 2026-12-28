import { Storage, Interior, Allocate, Capacity, Put, Read, Edit, Take,
    End, Transfer, Slide, Free, Enclose, Open, Exclusive, Access, Inspect,
    CharCode, Clear, Code8, Code16, FromCode, Insert, Len, ListAction, type ListActionKind, MachineTarget,
    wordTarget, Part, PartToChange, Pop, Push, Remove, ReplaceValue, Reserve, Resize, ScalarUnit, SliceAction, Swap } from "../../core/operations/machine.js";
import { Id } from "../../base/identity/id.js";
import { BuiltInTarget, Call, type Target } from "../../core/operations/call.js";
import { Bound, Find, through as inclusive } from "../../core/operations/compute.js";
import { Choose } from "../../core/operations/control.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { EntryStep, type Taken } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Error, is, type mut } from "../../platform/core.js";
import { type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { PendingOrders } from "../../types/builtins/orders.js";
import { kindWord, hasEntries, kindAbsence, kindBoolean, kindEntry } from "../../types/domains/domains.js";
import { builtBlockAllocate, builtBlockCapacity, builtBlockPut, builtBlockRead, builtBlockEdit,
    builtBlockTake, builtBlockEnd, builtBlockTransfer, builtBlockSlide, builtBlockFree,
    builtCellEnclose, builtCellOpen, builtCellExclusive, builtCellAccess, builtCellInspect,
    type BuiltIn, builtAdd, builtClear, builtCount, builtExchange, builtPart, builtPartToChange, builtPop, builtRemove, builtReserve,
    builtResize, familyList, builtCharacter, builtCharCode, builtCode8, builtCode16, builtFound, builtHas, builtInsert, builtLook } from "../../types/builtins/operations.js";
import { ownedPassing, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { ResourceCall, TypedExpression } from "../../typing/rows/expressions.js";
import { found, lengthOf, wanted } from "./arrays.js";
import { argumentsOf } from "../calls/calls.js";
import type { Frame } from "../frame/frame.js";
import { extended, through } from "../places/places.js";
import { read } from "../places/transfers.js";
import { widen } from "../places/unions.js";
import { constant, install, operand, resultOfExpression, stored } from "../values/values.js";

// Whether there is an entry with this key.
function has(frame: mut<Frame>, row: TypedExpression, values: mut<List<Taken | null>>): SlotId | null {
    const key = popRow(values);
    const map = popRow(values);
    if (key === null || !is<Id<Slot>>(map)) return null;
    const place = through(frame, map);
    const entry = found(frame, row.node, place, key, false);
    return present(frame, new Origin(row.node, roleWritten), entry);
}

// A loan of the value of the entry with this key, or of `null` if there is none.
function look(frame: mut<Frame>, row: TypedExpression, map: TypeId, values: mut<List<Taken | null>>): SlotId | null {
    const key = popRow(values);
    const source = popRow(values);
    if (key === null || !is<Id<Slot>>(source)) return null;
    const site = new Origin(row.node, roleWritten);
    const place = through(frame, source);
    const kind = frame.targets.primitive(kindEntry);
    const entry = frame.temporary(kind);
    const searched = wanted(frame, key);
    frame.emit(site, new Find(entry, place, searched, false, true));
    const valid = present(frame, site, entry);
    const scope = frame.scope();
    const result = frame.builder.loan(row.type, readPassing, scope);
    frame.arm();
    const inside = frame.targets.inside(map);
    const step = frame.builder.rows.steps.add(new EntryStep(entry, false, inside));
    const value = extended(frame, place, step, inside);
    const lent = read(frame, row.node, value, readPassing);
    const wide = widen(frame, row, inside, row.type, lent);
    install(frame, site, result, wide);
    const yes = frame.end();
    frame.arm();
    const absence = frame.targets.primitive(kindAbsence);
    const nothing = constant(frame, absence, Scalar.absent());
    const lost = stored(frame, row.node, absence, nothing, readPassing);
    const missing = widen(frame, row, absence, row.type, lost);
    install(frame, site, result, missing);
    const no = frame.end();
    const test = frame.builder.place(valid);
    frame.emit(site, new Choose(test, yes, no));
    return result;
}

// Whether the entry is one.
export function present(frame: mut<Frame>, origin: Origin, entry: SlotId): SlotId {
    const place = frame.builder.place(entry);
    const copied = read(frame, origin.node, place, ownedPassing);
    const run = frame.builder.rows.pool.single(frame.builder.rows.taken.add(copied));
    const truth = frame.targets.primitive(kindBoolean);
    const result = frame.temporary(truth);
    const target = new BuiltInTarget(builtFound, frame.targets.primitive(kindEntry), null, null);
    frame.emit(origin, new Call(result, target, run));
    return result;
}

// A new element can have each position up to the count. Nothing has been taken when this fails, so the value ends with the statement.
function admit(frame: mut<Frame>, row: TypedExpression, call: ResourceCall, values: List<Taken | null>): void {
    const count = rowCount(values);
    const list = rowAt(values, count - 3);
    const position = rowAt(values, count - 2);
    if (position === null || !is<Id<Slot>>(list)) return;
    const site = new Origin(row.node, roleWritten);
    const place = through(frame, list);
    const length = lengthOf(frame, row.node, place, call.type);
    const index = operand(frame, position);
    const limit = operand(frame, length);
    frame.emit(site, new Bound(index, limit, inclusive, true, false));
}

function listAction(op: BuiltIn): ListActionKind {
    if (op.same(builtCount)) return new Len();
    if (op.same(builtExchange)) return new Swap();
    if (op.same(builtAdd)) return new Push();
    if (op.same(builtInsert)) return new Insert();
    if (op.same(builtPop)) return new Pop();
    if (op.same(builtRemove)) return new Remove();
    if (op.same(builtClear)) return new Clear();
    if (op.same(builtResize)) return new Resize();
    if (op.same(builtReserve)) return new Reserve();
    throw new Error("Unknown operation of a list");
}

function carrierTarget(op: BuiltIn, type: TypeId): MachineTarget | null {
    if (op.same(builtBlockAllocate)) return new MachineTarget(new Storage(new Allocate()), type, null);
    if (op.same(builtBlockCapacity)) return new MachineTarget(new Storage(new Capacity()), type, null);
    if (op.same(builtBlockPut)) return new MachineTarget(new Storage(new Put()), type, null);
    if (op.same(builtBlockRead)) return new MachineTarget(new Storage(new Read()), type, null);
    if (op.same(builtBlockEdit)) return new MachineTarget(new Storage(new Edit()), type, null);
    if (op.same(builtBlockTake)) return new MachineTarget(new Storage(new Take()), type, null);
    if (op.same(builtBlockEnd)) return new MachineTarget(new Storage(new End()), type, null);
    if (op.same(builtBlockTransfer)) return new MachineTarget(new Storage(new Transfer()), type, null);
    if (op.same(builtBlockSlide)) return new MachineTarget(new Storage(new Slide()), type, null);
    if (op.same(builtBlockFree)) return new MachineTarget(new Storage(new Free()), type, null);
    if (op.same(builtCellEnclose)) return new MachineTarget(new Interior(new Enclose()), type, null);
    if (op.same(builtCellOpen)) return new MachineTarget(new Interior(new Open()), type, null);
    if (op.same(builtCellExclusive)) return new MachineTarget(new Interior(new Exclusive()), type, null);
    if (op.same(builtCellAccess)) return new MachineTarget(new Interior(new Access()), type, null);
    if (op.same(builtCellInspect)) return new MachineTarget(new Interior(new Inspect()), type, null);
    return null;
}

function targetOf(frame: Frame, call: ResourceCall): Target {
    const op = call.operation;
    const direct = carrierTarget(op, call.type);
    if (direct !== null) return direct;
    if (op.same(builtCharacter)) return new MachineTarget(new ScalarUnit(new FromCode()), call.type, null);
    if (op.same(builtCharCode)) return new MachineTarget(new ScalarUnit(new CharCode()), call.type, null);
    if (op.same(builtCode8)) return new MachineTarget(new ScalarUnit(new Code8()), call.type, null);
    if (op.same(builtCode16)) return new MachineTarget(new ScalarUnit(new Code16()), call.type, null);
    const last = call.input;
    const view = last === null ? null : last.view;
    if (op.replaces()) return new MachineTarget(new ReplaceValue(), call.type, view);
    const orders = call.orders;
    if (frame.targets.kind(call.type).same(kindWord) && !is<PendingOrders>(orders)) return wordTarget(op, call.type, orders);
    if (op.same(builtPart)) return new MachineTarget(new SliceAction(new Part()), call.type, null);
    if (op.same(builtPartToChange)) return new MachineTarget(new SliceAction(new PartToChange()), call.type, null);
    if (op.family.same(familyList) && !hasEntries(frame.targets.kind(call.type))) {
        return new MachineTarget(new ListAction(listAction(op), null), call.type, null);
    }
    return new BuiltInTarget(op, call.type, view, call.orders);
}

export function operate(frame: mut<Frame>, row: TypedExpression, call: ResourceCall, values: mut<List<Taken | null>>): SlotId | null {
    if (call.operation.same(builtHas)) return has(frame, row, values);
    if (call.operation.same(builtLook)) return look(frame, row, call.type, values);
    if (call.operation.same(builtInsert)) admit(frame, row, call, values);
    const run = argumentsOf(frame, call.count, values);
    if (run === null) return null;
    const mode = call.operation.resultMode();
    const result = resultOfExpression(frame, row.type, mode);
    const target = targetOf(frame, call);
    frame.emit(new Origin(row.node, roleWritten), new Call(result, target, run));
    return result;
}
