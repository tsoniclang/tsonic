import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { ArrayBuild, ArrayFill } from "../../core/operations/build.js";
import { BuiltInTarget, Call } from "../../core/operations/call.js";
import { builtAdd, builtAppend, builtAppendOwned, builtCount } from "../../types/builtins/operations.js";
import { below, Bound, Compare, Convert, Find } from "../../core/operations/compute.js";
import { StaticConstant } from "../../core/storage/constant.js";
import { Choose } from "../../core/operations/control.js";
import { Origin, patternOrigin, roleCondition, roleResult, roleWritten } from "../../core/storage/origin.js";
import { ElementStep, type Operand, type PlaceId, type Taken, EntryStep } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { domainUInt32 } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List, popRow } from "../../platform/list.js";
import { kindAbsence, kindBoolean, kindSlice, kindUInt32, lengthVaries, kindEntry, hasEntries } from "../../types/domains/domains.js";
import { relationLess } from "../../types/domains/operators.js";
import { mutablePassing, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ArrayValue, type Element, type ExpressionId, type IndexFrom, ListSource, ListValue, type TypedExpression } from "../../typing/rows/expressions.js";
import { argumentsOf } from "../calls/calls.js";
import type { Frame } from "../frame/frame.js";
import { unpin } from "../places/pins.js";
import { through } from "../places/places.js";
import { read } from "../places/transfers.js";
import { widen } from "../places/unions.js";
import { constant, install, operand } from "../values/values.js";

export function unsigned(frame: mut<Frame>, n: uint32): Taken {
    const type = frame.targets.primitive(kindUInt32);
    return constant(frame, type, Scalar.number(domainUInt32, new NumericBits(0, n)));
}

export function extentOf(frame: mut<Frame>, term: TypeId): Taken {
    if (frame.targets.open(term)) {
        const domain = frame.targets.primitive(kindUInt32);
        return frame.constants.add(new StaticConstant(domain, term));
    }
    const size = frame.targets.size(term);
    return unsigned(frame, size);
}

// The number of elements that a list has now.
function countOf(frame: mut<Frame>, node: NodeId, list: PlaceId, type: TypeId): SlotId {
    const held = read(frame, node, list, readPassing);
    let inputs = new IdList<Taken>();
    const receiver = frame.builder.rows.taken.add(held);
    inputs.append(receiver);
    const domain = frame.targets.primitive(kindUInt32);
    const count = frame.temporary(domain);
    const taken = frame.builder.rows.pool.run(inputs);
    frame.emit(new Origin(node, roleWritten), new Call(count, new BuiltInTarget(builtCount, type, null), taken));
    return count;
}

// How many elements the array or the list has. `bound` is the extent of an array, or the type of a list or slice.
export function lengthOf(frame: mut<Frame>, node: NodeId, place: PlaceId, bound: TypeId): Taken {
    const kind = frame.targets.kind(bound);
    return lengthVaries(kind) ? countOf(frame, node, place, bound) : extentOf(frame, bound);
}

// The key is a loan or a value of its own.
export function wanted(frame: mut<Frame>, key: Taken): Operand { return is<Id<Slot>>(key) ? through(frame, key) : key; }

// Searches the entry of a key.
export function found(frame: mut<Frame>, node: NodeId, map: PlaceId, key: Taken, fails: boolean): SlotId {
    const type = frame.targets.primitive(kindEntry);
    const entry = frame.temporary(type);
    const operand = wanted(frame, key);
    frame.emit(new Origin(node, roleWritten), new Find(entry, map, operand, fails, false));
    return entry;
}

export function buildArray(frame: mut<Frame>, row: TypedExpression, array: ArrayValue,
    values: mut<List<Taken | null>>): SlotId | null {
    const inputs = argumentsOf(frame, array.count, values);
    if (inputs === null) return null;
    const result = frame.temporary(row.type);
    const site = new Origin(row.node, roleWritten);
    if (array.fill) frame.emit(site, new ArrayFill(result, row.type));
    else frame.emit(site, new ArrayBuild(result, row.type, inputs));
    return result;
}

// The number of single elements before the first source.
export function leading(rows: TypedRows, list: ListValue): uint32 {
    let count: uint32 = 0;
    while (count < list.count && !is<ListSource>(rows.expressions.at(rows.argument(list.first, count)).meaning)) count += 1;
    return count;
}

function following(rows: TypedRows, list: ListValue, position: uint32): uint32 {
    let count: uint32 = 0;
    for (let next = position + 1; next < list.count; next += 1) {
        if (!is<ListSource>(rows.expressions.at(rows.argument(list.first, next)).meaning)) count += 1;
    }
    return count;
}

export function beginList(frame: mut<Frame>, rows: TypedRows, row: TypedExpression, list: ListValue,
    values: mut<List<Taken | null>>): SlotId | null {
    const inputs = argumentsOf(frame, leading(rows, list), values);
    if (inputs === null) return null;
    const result = frame.temporary(row.type);
    frame.emit(new Origin(row.node, roleWritten), new ArrayBuild(result, row.type, inputs));
    return result;
}

// The list lies below the value. Null if one of them never arrives.
export function fillList(frame: mut<Frame>, rows: TypedRows, row: TypedExpression, position: uint32,
    values: mut<List<Taken | null>>): Taken | null {
    const value = popRow(values);
    const target = popRow(values);
    const list = row.meaning;
    if (value === null || !is<Id<Slot>>(target) || !is<ListValue>(list)) return null;
    const part = rows.expressions.at(rows.argument(list.first, position));
    const place = frame.builder.place(target);
    const held = read(frame, part.node, place, mutablePassing);
    let inputs = new IdList<Taken>();
    inputs.append(frame.builder.rows.taken.add(held));
    const source = part.meaning;
    let operation = builtAdd;
    if (is<ListSource>(source)) {
        const lent = frame.targets.kind(rows.expressions.at(source.list).type).same(kindSlice);
        operation = lent ? builtAppend : builtAppendOwned;
        const room = unsigned(frame, following(rows, list, position));
        inputs.append(frame.builder.rows.taken.add(room));
    }
    inputs.append(frame.builder.rows.taken.add(value));
    const taken = frame.builder.rows.pool.run(inputs);
    frame.emit(new Origin(part.node, roleWritten), new Call(null, new BuiltInTarget(operation, row.type, null), taken));
    return target;
}

// Evaluate and check the index before evaluating the next step or the value of a store.
export class Snapshot implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly element: Element;

    private readonly hold: SlotId | null;
    // The place of the array, if it was needed.
    private readonly place: PlaceId | null;

    constructor(id: ExpressionId, element: Element, hold: SlotId | null, place: PlaceId | null) {
        this.hold = hold;
        this.place = place;
        this.id = id;
        this.element = element;
    }

    save(frame: mut<Frame>, rows: TypedRows, value: Taken): void {
        const part = this.element;
        const row = rows.expressions.at(this.id);
        unpin(frame, row.node, this.hold);
        const index = part.known === null || !is<Id<Slot>>(value) ? value : unsigned(frame, part.known);
        const bound = part.bound;
        const list = this.place;
        if (bound !== null && hasEntries(frame.targets.kind(bound))) {
            if (list === null) return;
            const entry = found(frame, row.node, list, index, true);
            const inside = frame.builder.rows.steps.add(new EntryStep(entry, false, row.type));
            frame.remember(this.id, inside);
            return;
        }
        let check: uint32 | null = null;
        if (bound !== null) {
            const growing = lengthVaries(frame.targets.kind(bound));
            if (growing && list === null) return;
            const length = list === null ? extentOf(frame, bound) : lengthOf(frame, row.node, list, bound);
            const left = operand(frame, index);
            const right = operand(frame, length);
            // A pattern supplies its own index. The expression it takes
            // apart is the other site of the bound, including in instances.
            const generated = rows.expressions.at(part.index).node.same(row.node);
            const site = generated ? patternOrigin(row.node, rows.expressions.at(part.base).node) : new Origin(row.node, roleWritten);
            check = frame.emit(site, new Bound(left, right, below, true, rows.acknowledged(this.id))).position;
        }
        const step = frame.builder.rows.steps.add(new ElementStep(index, row.type, check));
        frame.remember(this.id, step);
    }
}

// The success edge proves that the number is an index. On failure the factory returns absence.
export function finite(frame: mut<Frame>, row: TypedExpression, from: IndexFrom, value: Taken | null): Taken | null {
    if (value === null) return null;
    const length = extentOf(frame, from.extent);
    const index = operand(frame, value);
    const limit = operand(frame, length);
    const logical = frame.targets.primitive(kindBoolean);
    const valid = frame.temporary(logical);
    const condition = new Origin(row.node, roleCondition);
    frame.emit(condition, new Compare(valid, relationLess, domainUInt32, index, limit));
    const result = frame.temporary(row.type);
    const site = new Origin(row.node, roleResult);
    frame.arm();
    const converted = frame.temporary(from.finite);
    frame.emit(site, new Convert(converted, from.conversion.operation, index, from.conversion.fails));
    const present = widen(frame, row, from.finite, row.type, converted);
    install(frame, site, result, present);
    const yes = frame.end();
    frame.arm();
    const absence = frame.targets.primitive(kindAbsence);
    const empty = constant(frame, absence, Scalar.absent());
    const missing = widen(frame, row, absence, row.type, empty);
    install(frame, site, result, missing);
    const no = frame.end();
    const test = frame.builder.place(valid);
    frame.emit(condition, new Choose(test, yes, no));
    return result;
}
