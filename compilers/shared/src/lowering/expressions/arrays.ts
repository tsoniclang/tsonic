import {
    AppendRange,
    Construct,
    type ConstructionPart,
    Fill as ZeroFill,
    Initializer,
} from "../../core/bodies/expressions.js";
import type { Child } from "../../core/bodies/links.js";
import { Enter, Install, type Point, ProofOnly } from "../../core/bodies/structure.js";
import { Complete as CompletePhase, Invoke as InvokePhase } from "../../core/bodies/structure.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { ArrayBuild, ArrayFill } from "../../core/operations/build.js";
import { Call } from "../../core/operations/call.js";
import {
    listAppend,
    listAppendOwned,
    listLen,
    ListAction,
    type ListActionKind,
    MachineTarget,
    listPush,
} from "../../core/operations/machine.js";
import { below, Bound } from "../../core/operations/compute.js";
import { type ConstantId, StaticConstant } from "../../core/storage/constant.js";
import { Origin, patternOrigin, roleWritten } from "../../core/storage/origin.js";
import { ElementStep, type PlaceId, type Taken } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { domainUInt32 } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Error, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../../platform/list.js";
import { builtPart } from "../../types/builtins/operations.js";
import { kindList, kindSlice, kindUInt32, lengthVaries } from "../../types/domains/domains.js";
import { mutablePassing, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../../typing/rows/body.js";
import {
    type ArrayValue,
    type Element,
    type ExpressionId,
    ListSource,
    ResourceCall,
    type ListValue,
    type TypedExpression,
} from "../../typing/rows/expressions.js";
import { argumentsOf } from "../calls/calls.js";
import type { Frame } from "../frame/frame.js";
import { unpin } from "../places/pins.js";
import { read } from "../places/transfers.js";
import { constant, operand } from "../values/values.js";

export function unsigned(frame: mut<Frame>, n: uint32): ConstantId {
    const type = frame.targets.primitive(kindUInt32);
    return constant(frame, type, Scalar.number(domainUInt32, new NumericBits(0, 0, 0, n)));
}

export function extentOf(frame: mut<Frame>, term: TypeId): ConstantId {
    if (frame.targets.open(term)) {
        const domain = frame.targets.primitive(kindUInt32);
        return frame.constants.add(new StaticConstant(domain, term));
    }
    const size = frame.targets.size(term);
    return unsigned(frame, size);
}

// The number of elements that a list has now.
function countOf(frame: mut<Frame>, node: NodeId, list: PlaceId, type: TypeId): SlotId {
    const held = read(frame, node, list, readPassing, new ProofOnly());
    let inputs = new IdList<Taken>();
    const receiver = frame.builder.rows.taken.add(held);
    inputs.append(receiver);
    const domain = frame.targets.primitive(kindUInt32);
    const count = frame.temporary(domain);
    const taken = frame.builder.rows.pool.run(inputs);
    frame.emit(
        new Origin(node, roleWritten),
        new Call(count, new MachineTarget(new ListAction(listLen), type), taken),
        new InvokePhase(),
    );
    return count;
}

// How many elements the array or the list has. `bound` is the extent of an array, or the type of a list or slice.
export function lengthOf(frame: mut<Frame>, node: NodeId, place: PlaceId, bound: TypeId): Taken {
    const kind = frame.targets.kind(bound);
    return lengthVaries(kind) ? countOf(frame, node, place, bound) : extentOf(frame, bound);
}

// These fixed inputs install together after the last argument has arrived.
function initial(frame: mut<Frame>, count: uint32, parts: mut<List<ConstructionPart<Child>>>, install: Point): void {
    for (let i: uint32 = 0; i < count; i += 1) {
        const child = frame.occurrences.child(install);
        appendRow<ConstructionPart<Child>>(parts, new Initializer<Child>(i, child, install));
    }
}

export function buildArray(
    frame: mut<Frame>,
    row: TypedExpression,
    array: ArrayValue,
    values: mut<List<Taken | null>>,
): Construct<Child> | ZeroFill {
    const inputs = argumentsOf(frame, array.count, values);
    const result = frame.temporary(row.type);
    const site = new Origin(row.node, roleWritten);
    appendRow<Taken | null>(values, inputs === null ? null : result);
    if (array.fill) {
        frame.emit(site, new ArrayFill(result, row.type), new CompletePhase());
        return new ZeroFill();
    }
    let parts = createList<ConstructionPart<Child>>();
    const complete = frame.builder.point(new CompletePhase());
    initial(frame, array.count, parts, complete);
    if (inputs !== null) {
        frame.emitAt(site, new ArrayBuild(result, row.type, inputs), complete);
    }
    return new Construct<Child>(frame.builder.binding(result), move(parts), complete);
}

// The number of single elements before the first source.
export function leading(rows: TypedRows, list: ListValue): uint32 {
    let count: uint32 = 0;
    while (count < list.count && !is<ListSource>(rows.expressions.at(rows.argument(list.first, count)).meaning)) {
        count += 1;
    }
    return count;
}

// Only a list lent by the spread itself has this full-range conversion.
// A written range already had slice type before the spread was checked.
export function spreadInput(frame: Frame, rows: TypedRows, row: TypedExpression, source: ListSource): ExpressionId {
    const view = rows.expressions.at(source.list);
    const op = view.meaning;
    if (
        frame.targets.kind(row.type).same(kindList) &&
        frame.targets.kind(view.type).same(kindSlice) &&
        is<ResourceCall>(op) &&
        op.operation.same(builtPart) &&
        op.count === 1
    ) {
        return rows.argument(op.first, 0);
    }
    return source.list;
}

// Begin with count elements, or append one part with count individual elements still to come.
export class Fill implements ImplicitlyCopyable {
    private readonly id: ExpressionId;
    private readonly part: ExpressionId | null;
    private readonly count: uint32;

    constructor(id: ExpressionId, part: ExpressionId | null, count: uint32) {
        this.id = id;
        this.part = part;
        this.count = count;
    }

    initial(): boolean {
        return this.part === null;
    }

    apply(
        frame: mut<Frame>,
        rows: TypedRows,
        values: mut<List<Taken | null>>,
        parts: mut<List<ConstructionPart<Child>>>,
    ): SlotId {
        const row = rows.expressions.at(this.id);
        const id = this.part;
        if (id === null) {
            const inputs = argumentsOf(frame, this.count, values);
            if (inputs === null) {
                throw new Error("Incomplete leading list elements");
            }
            const enter = frame.builder.point(new Enter());
            initial(frame, this.count, parts, enter);
            const result = frame.temporary(row.type);
            frame.emitAt(new Origin(row.node, roleWritten), new ArrayBuild(result, row.type, inputs), enter);
            return result;
        }
        const value = popRow(values);
        const target = popRow(values);
        if (value === null || !is<Id<Slot>>(target)) {
            throw new Error("Incomplete list append");
        }
        const part = rows.expressions.at(id);
        const source = part.meaning;
        const install = frame.builder.point(new Install());
        const child = frame.occurrences.child(install);
        if (is<ListSource>(source)) {
            const input = spreadInput(frame, rows, part, source);
            const whole = frame.targets.kind(rows.expressions.at(input).type).same(kindList);
            appendRow<ConstructionPart<Child>>(parts, new AppendRange<Child>(child, this.count, install, whole));
        } else {
            const position = rowCount(parts);
            appendRow<ConstructionPart<Child>>(parts, new Initializer<Child>(position, child, install));
        }
        const place = frame.builder.place(target);
        const held = read(frame, part.node, place, mutablePassing, new ProofOnly());
        let inputs = new IdList<Taken>();
        inputs.append(frame.builder.rows.taken.add(held));
        let operation: ListActionKind = listPush;
        if (is<ListSource>(source)) {
            const lent = frame.targets.kind(rows.expressions.at(source.list).type).same(kindSlice);
            operation = lent ? listAppend : listAppendOwned;
            const room = unsigned(frame, this.count);
            inputs.append(frame.builder.rows.taken.add(room));
        }
        inputs.append(frame.builder.rows.taken.add(value));
        const taken = frame.builder.rows.pool.run(inputs);
        frame.emitAt(
            new Origin(part.node, roleWritten),
            new Call(null, new MachineTarget(new ListAction(operation), row.type), taken),
            install,
        );
        return target;
    }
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
        let check: uint32 | null = null;
        if (bound !== null) {
            const growing = lengthVaries(frame.targets.kind(bound));
            if (growing && list === null) {
                return;
            }
            const length = list === null ? extentOf(frame, bound) : lengthOf(frame, row.node, list, bound);
            const left = operand(frame, index);
            const right = operand(frame, length);
            // A pattern supplies its own index. The expression it takes
            // apart is the other site of the bound, including in instances.
            const generated = rows.expressions.at(part.index).node.same(row.node);
            const site = generated
                ? patternOrigin(row.node, rows.expressions.at(part.base).node)
                : new Origin(row.node, roleWritten);
            const bounds = frame.occurrences.bounds(frame.builder);
            check = frame.emitAt(
                site,
                new Bound(left, right, below, true, rows.acknowledged(this.id)),
                bounds,
            ).position;
        } else {
            frame.occurrences.bounds(frame.builder);
        }
        const step = frame.builder.rows.steps.add(new ElementStep(index, row.type, check));
        frame.remember(this.id, step);
    }
}
