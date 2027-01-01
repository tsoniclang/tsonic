import { Literal, Read } from "../../core/bodies/expressions.js";
import { kindUInt32 } from "../../types/domains/domains.js";
import { type BindingRef, Complete } from "../../core/bodies/structure.js";
import { Destructure, Part, PatternCheck, PatternDelivery } from "../../core/bodies/statements.js";
import type { Child } from "../../core/bodies/links.js";
import { appendRow, createList } from "../../platform/list.js";
import { Acquire as AcquirePhase, Check as CheckPhase } from "../../core/bodies/structure.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { below, Bound } from "../../core/operations/compute.js";
import { Origin, patternOrigin, roleWritten } from "../../core/storage/origin.js";
import { NamedElement, OtherElements, Unpack, UnpackList } from "../../core/operations/parts.js";
import type { Taken } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { ownedPassing } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import type { ExpressionId } from "../../typing/rows/expressions.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { projected } from "../places/places.js";
import { Move } from "../../core/operations/transfer.js";
import { Transfer, View, type TypedExpression, Read as LocalRead } from "../../typing/rows/expressions.js";
import { Local, type LocalId } from "../../typing/rows/locals.js";
import { Expecting, Unpacking, UnpackingList, type Sequence, Declaration } from "../../typing/rows/statements.js";
import { extentOf, unsigned } from "../expressions/arrays.js";
import { granted } from "../expressions/expressions.js";
import type { Frame } from "../frame/frame.js";
import { install, operand } from "../values/values.js";

// The value in a slot. Null if the path ends in the expression.
function value(frame: mut<Frame>, rows: TypedRows, origin: Origin, source: ExpressionId): SlotId | null {
    const given: Taken | null = granted(frame, rows, source, ownedPassing);
    if (given === null) {
        return null;
    }
    if (is<Id<Slot>>(given)) {
        return given;
    }
    const slot = frame.temporary(rows.expressions.at(source).type);
    install(frame, origin, slot, given);
    return slot;
}

// Select storage from typed transfers before opening any of the pattern's occurrences.
export class PatternBindings {
    private readonly names: PairIndex;
    private readonly checked: PairIndex;
    private staged: PairIndex;

    constructor(rows: TypedRows, group: Sequence) {
        let names = new PairIndex();
        let checked = new PairIndex();
        for (let i: uint32 = 0; i < group.count; i += 1) {
            const action = rows.statements.at(rows.child(group, i)).action;
            if (is<Unpacking | UnpackingList>(action)) {
                const first = is<Unpacking>(action) ? action.first : action.first;
                const count = is<Unpacking>(action) ? action.count : action.filled();
                for (let j: uint32 = 0; j < count; j += 1) {
                    names.insert(first + j, 0, first);
                }
                continue;
            }
            if (!is<Declaration>(action) || action.initializer === null || i === 0) {
                continue;
            }
            const transfer = rows.expressions.at(action.initializer).meaning;
            if (!is<Transfer>(transfer) || !transfer.moving) {
                continue;
            }
            const path = rows.expressions.at(transfer.operand);
            const access = path.meaning;
            const read = is<View>(access) ? rows.expressions.at(access.base).meaning : access;
            if (!is<LocalRead>(read)) {
                continue;
            }
            const input = read.local;
            const first = names.lookup(input.position, 0);
            const from = rows.locals.at(input);
            const to = rows.locals.at(action.local);
            if (
                first === null ||
                to.name === null ||
                !from.content.owned() ||
                !to.content.owned() ||
                !path.type.same(to.type)
            ) {
                continue;
            }
            const before = rows.statements.at(rows.child(group, i - 1)).action;
            if (is<Expecting>(before) && is<Id<Local>>(before.limit) && before.limit.position === first) {
                checked.insert(first, before.position, input.position);
                names.insert(input.position, 3, transfer.operand.position);
            } else if (is<View>(access) || !from.type.same(to.type)) {
                continue;
            }
            names.insert(input.position, 1, action.local.position);
            names.insert(action.local.position, 2, input.position);
        }
        this.names = move(names);
        this.checked = move(checked);
        this.staged = new PairIndex();
    }

    declare(this: mut<PatternBindings>, frame: mut<Frame>, rows: TypedRows, input: LocalId): void {
        frame.declare(input, rows.locals.at(this.destination(input)));
        if (this.names.lookup(input.position, 3) !== null) {
            const temporary = rows.locals.at(input);
            const scope = frame.scope();
            const slot = frame.builder.loan(temporary.type, temporary.content, scope, null);
            this.staged.insert(input.position, 0, slot.position);
        }
    }

    storage(frame: Frame, input: LocalId): SlotId {
        const slot = this.staged.lookup(input.position, 0);
        return slot === null ? frame.slot(input) : new Id<Slot>(slot);
    }

    deliver(frame: mut<Frame>, rows: TypedRows, action: Expecting, origin: Origin): PatternDelivery | null {
        const limit = action.limit;
        if (!is<Id<Local>>(limit)) {
            return null;
        }
        const id = this.checked.lookup(limit.position, action.position);
        if (id === null) {
            return null;
        }
        const operand = this.names.lookup(id, 3);
        if (operand === null) {
            throw new Error("Missing checked pattern operand");
        }
        const input = new Id<Local>(id);
        const staged = this.storage(frame, input);
        const target = frame.slot(input);
        const place = projected(frame, rows, new Id<TypedExpression>(operand), staged, false);
        const acquire = frame.builder.point(new AcquirePhase());
        frame.emitAt(origin, new Move(target, place), acquire);
        return new PatternDelivery(frame.builder.binding(staged), frame.builder.binding(target), acquire);
    }

    destination(input: LocalId): LocalId {
        const name = this.names.lookup(input.position, 1);
        return name === null ? input : new Id<Local>(name);
    }

    input(destination: LocalId): LocalId | null {
        const part = this.names.lookup(destination.position, 2);
        return part === null ? null : new Id<Local>(part);
    }
}

function declare(frame: mut<Frame>, rows: TypedRows, first: uint32, count: uint32, names: mut<PatternBindings>): void {
    for (let position: uint32 = 0; position < count; position += 1) {
        const id = new Id<Local>(first + position);
        names.declare(frame, rows, id);
    }
}

function list(
    frame: mut<Frame>,
    rows: TypedRows,
    action: UnpackingList,
    source: SlotId,
    names: PatternBindings,
): UnpackList {
    const parts = action.parts;
    let next = action.first;
    const count = action.counted ? frame.slot(new Id<Local>(next)) : null;
    if (action.counted) {
        next += 1;
    }
    let named = new IdList<NamedElement>();
    for (let position: uint32 = 0; position < parts.count; position += 1) {
        const slot = names.storage(frame, new Id<Local>(next));
        named.append(
            frame.builder.rows.elements.add(new NamedElement(rows.positions.at(parts.first + position), slot)),
        );
        next += 1;
    }
    const skipped = parts.skips ? frame.slot(new Id<Local>(next)) : null;
    if (parts.skips) {
        next += 1;
    }
    const tail = parts.rest ? frame.slot(new Id<Local>(next)) : null;
    const run = frame.builder.rows.pool.run(named);
    return new UnpackList(source, count, parts.width, run, new OtherElements(skipped, tail));
}

function record(frame: mut<Frame>, action: Unpacking, source: SlotId): Unpack {
    let slots = new IdList<Slot>();
    for (let position: uint32 = 0; position < action.count; position += 1) {
        slots.append(frame.slot(new Id<Local>(action.first + position)));
    }
    return new Unpack(source, frame.builder.rows.pool.run(slots));
}

// Allocate each part directly in its destination scope.
export function unpack(
    frame: mut<Frame>,
    rows: TypedRows,
    node: NodeId,
    action: Unpacking | UnpackingList,
    bindings: mut<PatternBindings>,
): void {
    const origin = new Origin(node, roleWritten);
    declare(
        frame,
        rows,
        is<Unpacking>(action) ? action.first : action.first,
        is<Unpacking>(action) ? action.count : action.filled(),
        bindings,
    );
    frame.beginExpression();
    const source = value(frame, rows, origin, is<Unpacking>(action) ? action.source : action.source);
    if (frame.stopped()) {
        return;
    }
    const take = frame.builder.point(new AcquirePhase());
    const input = frame.occurrences.child(take);
    let count: BindingRef | null = null;
    let skipped: BindingRef | null = null;
    let parts = createList<Part<Child>>();
    if (is<Unpacking>(action)) {
        for (let i: uint32 = 0; i < action.count; i += 1) {
            const slot = frame.slot(new Id<Local>(action.first + i));
            const acquire = frame.builder.point(new AcquirePhase());
            appendRow(parts, new Part<Child>(i, null, frame.builder.binding(slot), false, acquire));
        }
    } else {
        const names = action.parts;
        let next = action.first;
        if (action.counted) {
            count = frame.builder.binding(frame.slot(new Id<Local>(next)));
            next += 1;
        }
        let at: uint32 = 0;
        for (let i: uint32 = 0; i < names.width; i += 1) {
            const exists = at < names.count && rows.positions.at(names.first + at) === i;
            const binding = exists ? frame.builder.binding(bindings.storage(frame, new Id<Local>(next))) : null;
            const acquire = frame.builder.point(new AcquirePhase());
            appendRow(parts, new Part<Child>(i, null, binding, false, acquire));
            if (exists) {
                at += 1;
                next += 1;
            }
        }
        if (names.skips) {
            skipped = frame.builder.binding(frame.slot(new Id<Local>(next)));
            next += 1;
        }
        if (names.rest) {
            const slot = frame.slot(new Id<Local>(next));
            const acquire = frame.builder.point(new AcquirePhase());
            appendRow(parts, new Part<Child>(null, null, frame.builder.binding(slot), true, acquire));
        }
    }
    if (source !== null) {
        if (is<Unpacking>(action)) {
            const operation = record(frame, action, source);
            frame.emitAt(origin, operation, take);
        } else {
            const operation = list(frame, rows, action, source, bindings);
            frame.emitAt(origin, operation, take);
        }
    }
    const complete = frame.builder.point(new Complete());
    frame.endExpression(origin);
    frame.occurrences.endStatement(frame.builder, new Destructure<Child>(input, move(parts), complete, count, skipped));
}

export function expect(
    frame: mut<Frame>,
    rows: TypedRows,
    node: NodeId,
    action: Expecting,
    bindings: PatternBindings | null,
): void {
    const position = unsigned(frame, action.position);
    const index = operand(frame, position);
    const limit = action.limit;
    const origin = patternOrigin(node, action.source);
    const type = frame.targets.primitive(kindUInt32);
    frame.occurrences.expression(frame.builder, origin, type);
    let size: Taken;
    if (is<Id<Local>>(limit)) {
        const slot = frame.slot(limit);
        const read = new Read(frame.builder.binding(slot), frame.builder.acquisition(null));
        frame.occurrences.endExpression(frame.builder, read, ownedPassing, null);
        size = slot;
    } else {
        const extent = extentOf(frame, limit);
        frame.occurrences.endExpression(frame.builder, new Literal(extent, null), ownedPassing, null);
        size = extent;
    }
    const count = operand(frame, size);
    const check = frame.builder.point(new CheckPhase());
    const child = frame.occurrences.child(check);
    frame.emitAt(origin, new Bound(index, count, below, true, false), check);
    const delivery = bindings === null ? null : bindings.deliver(frame, rows, action, origin);
    frame.occurrences.endStatement(frame.builder, new PatternCheck<Child>(child, action.position, check, delivery));
}
