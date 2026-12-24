import { Id } from "../../src/base/id.js";
import { type Uint32Vector, zeros } from "../../src/base/uint32-vector.js";
import type { BodyRows } from "../../src/core/body.js";
import { Widen } from "../../src/core/build.js";
import { bodyOfTarget, BuiltInTarget, Call, elementUse, SlotTarget, ValueTarget } from "../../src/core/call.js";
import { Advance, Await, Loop, Yield } from "../../src/core/control.js";
import { Fillers, wholeSlot } from "../../src/core/fillers.js";
import { Inputs, resultOf } from "../../src/core/inputs.js";
import { ExternalKey, InstanceKey } from "../../src/core/key.js";
import { type Cleanup, partType } from "../../src/core/layout.js";
import type { Operation, OperationId, OperationRow } from "../../src/core/operation.js";
import type { PlaceId, Taken } from "../../src/core/place.js";
import { type LivePlace, Release, type ReleaseStep } from "../../src/core/release.js";
import { isResult, type Slot, type SlotId } from "../../src/core/slot.js";
import { Borrow, Copy, Move, Write } from "../../src/core/transfer.js";
import { type borrow, is, move, type mut, type uint32 } from "../../src/platform/core.js";
import { BodyList } from "../../src/program/body-list.js";
import { Outline } from "../../src/program/outline.js";
import type { Program } from "../../src/program/program.js";
import { TypeContents } from "../../src/program/type-contents.js";
import { kindAsyncSequence, kindCallable, kindInterface, kindSequence, kindTask } from "../../src/types/domains.js";
import type { TypeId, TypeRow } from "../../src/types/type-rows.js";

// The same answers as the files of `src/program`, by a search that begins again for each question.

// Whether running a body can start a task: a search from the body along what it calls and releases.
class SlowSearch {
    private seenBodies: Uint32Vector;
    private seenTypes: Uint32Vector;
    private readonly contents: TypeContents;

    constructor(program: Program) {
        this.seenBodies = zeros(new BodyList(program).count);
        this.seenTypes = zeros(program.types.count());
        this.contents = new TypeContents(program);
    }

    body(this: mut<SlowSearch>, program: Program, body: uint32): boolean {
        if (this.seenBodies.at(body) !== 0) return false;
        this.seenBodies.replace(body, 1);
        const bodies = new BodyList(program);
        if (bodies.form(program, body).waits) return true;
        const code = bodies.code(program, body);
        for (let position: uint32 = 0; position < code.facts.releases.count(); position += 1) {
            const step = code.facts.releases.at(new Id<ReleaseStep>(position));
            if (is<Release>(step) && !step.plain && this.release(program, step.type)) return true;
        }
        const rows: borrow<BodyRows> = code.body.rows;
        for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
            const operation = rows.operations.at(new Id<OperationRow>(position)).operation;
            if (is<Await | Advance>(operation)) return true;
            if (is<Yield>(operation)) {
                const value = operation.value;
                if (is<Id<Slot>>(value) && rows.slots.at(value).content.owned() && this.release(program, rows.slots.at(value).type)) return true;
            }
            if (is<Call>(operation) && this.call(program, rows, operation)) return true;
        }
        return false;
    }

    release(this: mut<SlowSearch>, program: Program, type: TypeId): boolean {
        if (this.seenTypes.at(type.position) !== 0) return false;
        this.seenTypes.replace(type.position, 1);
        const kind = program.types.kind(type);
        if (kind.same(kindTask) || kind.same(kindSequence) || kind.same(kindAsyncSequence) || kind.same(kindCallable) || kind.same(kindInterface)) return true;
        const layout = program.rows.classLayout(type);
        if (layout !== null && layout.form.category !== null) return true;
        for (let position: uint32 = 0; position < program.rows.cleanups.count(); position += 1) {
            const cleanup = program.rows.cleanups.at(new Id<Cleanup>(position));
            if (!cleanup.type.same(type)) continue;
            if (cleanup.hook !== null && this.body(program, new BodyList(program).instance(cleanup.hook))) return true;
            for (let part: uint32 = 0; part < cleanup.parts.count; part += 1) {
                if (this.release(program, partType(program.rows.parts.at(program.rows.pool.at(cleanup.parts, part))))) return true;
            }
        }
        return false;
    }

    private calls(type: TypeId): boolean { return this.contents.functions(type) || this.contents.interfaces(type); }

    private call(this: mut<SlowSearch>, program: Program, rows: BodyRows, call: Call): boolean {
        const target = call.target;
        if (is<Id<InstanceKey>>(target)) return this.body(program, new BodyList(program).instance(target));
        if (is<Id<ExternalKey>>(target)) {
            const signature = program.rows.externals.at(target).signature;
            if (this.gives(program, signature.result)) return true;
            for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
                const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, position));
                if (this.calls(input.type) || (input.content.owned() && this.release(program, input.type))) return true;
            }
            return false;
        }
        if (!is<BuiltInTarget>(target)) return true;
        const elements = elementUse(target);
        if (elements !== null && elements.operation.effect.elements.releases && this.release(program, elements.type)) return true;
        for (let position: uint32 = 0; position < call.inputs.count; position += 1) {
            const value = rows.taken.at(rows.pool.at(call.inputs, position));
            if (is<Id<Slot>>(value) && this.calls(rows.slots.at(value).type)) return true;
        }
        return false;
    }

    // Whether a value of the type owns a task: one step after the other, until nothing is new.
    private gives(program: Program, type: TypeId): boolean {
        let marks = zeros(program.types.count());
        for (let position: uint32 = 0; position < marks.count(); position += 1) {
            const kind = program.types.kind(new Id<TypeRow>(position));
            if (kind.same(kindTask) || kind.same(kindAsyncSequence)) marks.replace(position, 1);
        }
        const owned = this.contents.owned();
        let grows = true;
        while (grows) {
            grows = false;
            for (let part: uint32 = 0; part < marks.count(); part += 1) {
                if (marks.at(part) === 0) continue;
                for (let edge = owned.first(part); edge !== 0; edge = owned.next(edge)) {
                    if (marks.at(owned.target(edge)) !== 0) continue;
                    marks.replace(owned.target(edge), 1);
                    grows = true;
                }
            }
        }
        return marks.at(type.position) !== 0;
    }
}

export function slowBody(program: Program, body: uint32): boolean {
    let search = new SlowSearch(program);
    return search.body(program, body);
}
export function slowRelease(program: Program, type: uint32): boolean {
    let search = new SlowSearch(program);
    return search.release(program, new Id<TypeRow>(type));
}

function holds(marks: Uint32Vector, value: Id<Slot> | null): boolean { return value !== null && marks.at(value.position) !== 0; }

function slotOf(value: Taken): Id<Slot> | null { return is<Id<Slot>>(value) ? value : null; }

// Whether the place begins at a marked slot.
function begins(rows: BodyRows, place: PlaceId, marks: Uint32Vector): boolean {
    const root = rows.places.at(place).root;
    return is<Id<Slot>>(root) && holds(marks, root);
}

// One for each slot that the whole value of the slot can go to. With `lent` also the loans for change of them.
function reachedSlots(rows: BodyRows, slot: SlotId, lent: boolean): Uint32Vector {
    let marks = zeros(rows.slots.count());
    marks.replace(slot.position, 1);
    let grows = true;
    while (grows) {
        grows = false;
        for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
            const operation = rows.operations.at(new Id<OperationRow>(position)).operation;
            let from: Id<Slot> | null = null;
            let to: Id<Slot> | null = null;
            if (is<Write>(operation)) {
                from = slotOf(operation.value);
                to = wholeSlot(rows, operation.place);
            } else if (is<Widen>(operation)) {
                from = slotOf(operation.value);
                to = operation.result;
            } else if (is<Move>(operation)) {
                from = wholeSlot(rows, operation.place);
                to = operation.result;
            } else if (lent && is<Borrow>(operation) && operation.access.mutable()) {
                const root = rows.places.at(operation.place).root;
                from = is<Id<Slot>>(root) ? root : null;
                to = operation.result;
            }
            if (to === null || !holds(marks, from) || marks.at(to.position) !== 0) continue;
            marks.replace(to.position, 1);
            grows = true;
        }
    }
    return move(marks);
}

// Whether the operation takes one of the marked slots to where it is not known.
function takesAway(rows: BodyRows, operation: Operation, marks: Uint32Vector): boolean {
    if (is<Widen | Await | Advance | Borrow>(operation)) return false;
    if (is<Write>(operation) && wholeSlot(rows, operation.place) !== null) return false;
    if (is<Move>(operation)) return wholeSlot(rows, operation.place) === null && begins(rows, operation.place, marks);
    if (is<Copy>(operation)) return begins(rows, operation.place, marks);
    let inputs = new Inputs();
    inputs.read(rows, operation);
    for (let position: uint32 = 0; position < inputs.count(); position += 1) {
        const input = inputs.at(position);
        if (!input.taken || !holds(marks, input.slot)) continue;
        if (!is<Call>(operation)) return true;
        const target = operation.target;
        const callee = is<ValueTarget>(target) ? target.callee : is<SlotTarget>(target) ? rows.taken.at(rows.pool.at(operation.inputs, 0)) : null;
        if (!is<Id<Slot>>(callee) || !callee.same(input.slot)) return true;
    }
    return false;
}

function innermostLoop(rows: BodyRows, outline: Outline, operation: OperationId): OperationId | null {
    let found: OperationId | null = null;
    for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
        const id = new Id<OperationRow>(position);
        if (!is<Loop>(rows.operations.at(id).operation) || !outline.contains(id, operation)) continue;
        if (found === null || outline.contains(found, id)) found = id;
    }
    return found;
}

function staysInside(rows: BodyRows, outline: Outline, id: OperationId): boolean {
    const made = resultOf(rows.operations.at(id).operation);
    if (made === null) return false;
    const lent = reachedSlots(rows, made, true);
    for (let position: uint32 = 0; position < lent.count(); position += 1) {
        if (lent.at(position) !== 0 && isResult(rows.slots.at(new Id<Slot>(position)))) return false;
    }
    for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
        if (takesAway(rows, rows.operations.at(new Id<OperationRow>(position)).operation, lent)) return false;
    }
    const loop = innermostLoop(rows, outline, id);
    if (loop === null) return true;
    const holders = reachedSlots(rows, made, false);
    for (let position: uint32 = 0; position < holders.count(); position += 1) {
        if (holders.at(position) === 0) continue;
        const block = outline.scope(rows.slots.at(new Id<Slot>(position)).scope);
        if (block === 0) return false;
        const scope = new Id<OperationRow>(outline.owner(block) - 1);
        if (!scope.same(loop) && !outline.contains(loop, scope)) return false;
    }
    return true;
}

export function slowStays(program: Program, body: uint32): Uint32Vector {
    const code = new BodyList(program).code(program, body);
    const rows: borrow<BodyRows> = code.body.rows;
    const outline = new Outline(code.body);
    let marks = zeros(rows.operations.count());
    for (let position: uint32 = 0; position < marks.count(); position += 1) {
        if (staysInside(rows, outline, new Id<OperationRow>(position))) marks.replace(position, 1);
    }
    return move(marks);
}

export function marked(marks: Uint32Vector, position: uint32): boolean { return marks.at(position) !== 0; }

// The body whose frame could lie in the caller, by everything except the circles.
export function slowCallee(program: Program, body: uint32, operation: uint32): uint32 | null {
    const bodies = new BodyList(program);
    const code = bodies.code(program, body);
    const rows: borrow<BodyRows> = code.body.rows;
    const id = new Id<OperationRow>(operation);
    const call = rows.operations.at(id).operation;
    if (!is<Call>(call) || call.result === null) return null;
    const target = bodyOfTarget(call.target);
    if (target === null) return null;
    const callee = is<Id<InstanceKey>>(target) ? bodies.instance(target) : bodies.closure(target);
    const form = bodies.form(program, callee);
    if ((!form.waits && !form.yields) || !staysInside(rows, new Outline(code.body), id)) return null;
    const holders = reachedSlots(rows, call.result, false);
    const fillers = new Fillers(rows);
    for (let position: uint32 = 0; position < holders.count(); position += 1) {
        if (holders.at(position) !== 0 && fillers.source(new Id<Slot>(position)) === null) return null;
    }
    if (form.yields) return callee;
    for (let position: uint32 = 0; position < code.facts.live.count(); position += 1) {
        const root = rows.places.at(code.facts.live.at(new Id<LivePlace>(position)).place).root;
        if (is<Id<Slot>>(root) && holds(holders, root)) return null;
    }
    return callee;
}
