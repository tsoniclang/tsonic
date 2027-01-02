import { cloneOf, MachineTarget } from "../../../src/core/operations/machine.js";
import { Id } from "../../../src/base/identity/id.js";
import { type Uint32Vector, zeros } from "../../../src/base/identity/uint32-vector.js";
import type { BodyRows } from "../../../src/core/bodies/body.js";
import { ClosureBuild, InterfaceBuild, Widen } from "../../../src/core/operations/build.js";
import { bodyOfTarget, Call, SlotTarget, ValueTarget, releasedElement } from "../../../src/core/operations/call.js";
import { CallableConstant, type Constant } from "../../../src/core/storage/constant.js";
import { Advance, Await, Background, Loop, Produce, Yield } from "../../../src/core/operations/control.js";
import { Fillers, wholeSlot } from "../../../src/core/bodies/fillers.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import { Inputs, resultOf } from "../../../src/core/bodies/inputs.js";
import { type DeliveryKey, type ExternalId, ExternalKey, InstanceKey } from "../../../src/core/storage/key.js";
import { type Cleanup, type InterfaceLayout, partType } from "../../../src/core/storage/layout.js";
import type { Operation, OperationId, OperationRow } from "../../../src/core/operations/operation.js";
import type { PlaceId, Taken } from "../../../src/core/storage/place.js";
import { suspends } from "../../../src/core/bodies/walk.js";
import { type Release } from "../../../src/core/bodies/release.js";
import type { CallSignature } from "../../../src/core/storage/signature.js";
import { isResult, type Slot, type SlotId } from "../../../src/core/storage/slot.js";
import { Borrow, Copy, Move, Write } from "../../../src/core/operations/transfer.js";
import { type borrow, is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { BodyList } from "../../../src/program/rows/body-list.js";
import type { Entry } from "../../../src/program/rows/boundary.js";
import { Outline } from "../../../src/program/rows/outline.js";
import type { Program } from "../../../src/program/rows/program.js";
import { TypeContents } from "../../../src/program/types/type-contents.js";
import {
    kindAsyncSequence,
    kindCallable,
    kindInterface,
    kindSequence,
    kindTask,
} from "../../../src/types/domains/domains.js";
import type { TypeId, TypeRow } from "../../../src/types/rows/type-rows.js";

// The same answers as the files of `src/program`, by a search that begins again for each question.

function slowType(program: Program, rows: BodyRows, value: Taken): TypeId | null {
    if (is<Id<Slot>>(value)) {
        return rows.slots.at(value).type;
    }
    const constant = program.rows.constants.at(value);
    return is<CallableConstant>(constant) ? constant.type : null;
}

// Which types the program gives to code outside of it, and which it gets from there: every rule once more, until nothing is new.
class SlowOutside {
    private given: Uint32Vector;
    private got: Uint32Vector;
    private grows: boolean;

    constructor(program: Program, all: SlowOutside | null) {
        this.given = zeros(program.types.count());
        this.got = zeros(program.types.count());
        this.grows = true;
        const contents = new TypeContents(program);
        if (all !== null) {
            for (let i: uint32 = 0; i < program.types.count(); i += 1) {
                const type = new Id<TypeRow>(i);
                if (all.gives(type)) {
                    this.mark(type, false);
                }
                if (all.supplies(type) && program.types.kind(type).same(kindCallable)) {
                    this.mark(program.types.resultType(type), true);
                }
            }
        }
        while (this.grows) {
            this.grows = false;
            for (let row: uint32 = 0; row < program.rows.externals.count(); row += 1) {
                const external = program.rows.externals.at(new Id<ExternalKey>(row));
                if (all === null) {
                    this.passes(program, external.signature, 0, true);
                } else {
                    for (let i: uint32 = 0; i < external.signature.inputs.count; i += 1) {
                        const input = program.rows.inputs.at(program.rows.pool.at(external.signature.inputs, i));
                        if (external.rules.input(i).retained) {
                            this.mark(input.type, true);
                        }
                    }
                }
            }
            for (let row: uint32 = 0; row < program.rows.entries.count(); row += 1) {
                const entry = program.rows.entries.at(new Id<Entry>(row));
                const signature = program.rows.instances.at(entry.instance).signature;
                if (all === null) {
                    this.passes(program, signature, 0, false);
                } else {
                    // All incoming values were seeded above. Only the result
                    // leaves the invocation under the caller's ownership.
                    this.mark(signature.result, true);
                }
            }
            for (let row: uint32 = 0; row < program.rows.interfaces.count(); row += 1) {
                const layout = program.rows.interfaces.at(new Id<InterfaceLayout>(row));
                if (this.given.at(layout.type.position) === 0 && (all === null || !all.supplies(layout.type))) {
                    continue;
                }
                for (let slot: uint32 = 0; slot < layout.requirements.count; slot += 1) {
                    const requirement = program.rows.requirements.at(program.rows.pool.at(layout.requirements, slot));
                    if (this.given.at(layout.type.position) !== 0) {
                        this.passes(program, requirement.signature, 1, false);
                    } else {
                        this.mark(requirement.signature.result, true);
                    }
                }
            }
            this.calls(program);
            for (let position: uint32 = 0; position < program.types.count(); position += 1) {
                this.type(program, contents, new Id<TypeRow>(position));
            }
        }
    }

    supplies(type: TypeId): boolean {
        return this.given.at(type.position) !== 0;
    }
    gives(type: TypeId): boolean {
        return this.got.at(type.position) !== 0;
    }

    private mark(this: mut<SlowOutside>, type: TypeId, given: boolean): void {
        if (given ? this.given.at(type.position) !== 0 : this.got.at(type.position) !== 0) {
            return;
        }
        if (given) {
            this.given.replace(type.position, 1);
        } else {
            this.got.replace(type.position, 1);
        }
        this.grows = true;
    }

    // A call across the border. `given` says that the program is the one who calls.
    private passes(
        this: mut<SlowOutside>,
        program: Program,
        signature: CallSignature,
        from: uint32,
        given: boolean,
    ): void {
        for (let position = from; position < signature.inputs.count; position += 1) {
            const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, position));
            this.mark(input.type, given);
            if (input.content.mutable()) {
                this.mark(input.type, !given);
            }
        }
        this.mark(signature.result, !given);
    }

    private calls(this: mut<SlowOutside>, program: Program): void {
        const bodies = new BodyList(program);
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const rows: borrow<BodyRows> = bodies.code(program, body).body.rows;
            for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
                const call = rows.operations.at(new Id<OperationRow>(position)).operation;
                if (!is<Call>(call) || !is<SlotTarget>(call.target)) {
                    continue;
                }
                const seen = slowType(program, rows, rows.taken.at(rows.pool.at(call.inputs, 0)));
                if (seen === null || this.got.at(seen.position) === 0) {
                    continue;
                }
                if (call.result !== null) {
                    this.mark(rows.slots.at(call.result).type, false);
                }
                for (let input: uint32 = 1; input < call.inputs.count; input += 1) {
                    const value = rows.taken.at(rows.pool.at(call.inputs, input));
                    if (!is<Id<Slot>>(value)) {
                        continue;
                    }
                    this.mark(rows.slots.at(value).type, true);
                    if (rows.slots.at(value).content.mutable()) {
                        this.mark(rows.slots.at(value).type, false);
                    }
                }
            }
        }
    }

    private type(this: mut<SlowOutside>, program: Program, contents: TypeContents, type: TypeId): void {
        const parts = contents.named();
        for (let edge = parts.first(type.position); edge !== 0; edge = parts.next(edge)) {
            if (this.given.at(parts.target(edge)) !== 0) {
                this.mark(type, true);
            }
            if (this.got.at(parts.target(edge)) !== 0) {
                this.mark(type, false);
            }
        }
        const given = this.given.at(type.position) !== 0;
        const got = this.got.at(type.position) !== 0;
        if ((!given && !got) || program.types.open(type)) {
            return;
        }
        const kind = program.types.kind(type);
        const layout = program.rows.classLayout(type);
        if (contents.changes(type) || (layout !== null && layout.form.reference)) {
            this.mark(type, true);
            this.mark(type, false);
        }
        if (!kind.same(kindCallable)) {
            return;
        }
        for (let position: uint32 = 0; position < program.types.parameterCount(type); position += 1) {
            const input = program.types.input(type, position);
            if (got || input.access.mutable()) {
                this.mark(input.type, true);
            }
            if (given || input.access.mutable()) {
                this.mark(input.type, false);
            }
        }
        if (given) {
            this.mark(program.types.resultType(type), true);
        }
        if (got) {
            this.mark(program.types.resultType(type), false);
        }
    }
}

// Whether running a body can start a task: a search from the body along what it calls and releases.
// Search from one holder through each possible native producer independently.
function nativeWalk(program: Program, code: Verified, slot: SlotId | null): boolean {
    if (slot === null || !program.types.kind(code.body.slot(slot).type).same(kindSequence)) {
        return false;
    }
    const outline = new Outline(code.body);
    for (let i: uint32 = 0; i < code.body.operationCount(); i += 1) {
        const maker = new Id<OperationRow>(i);
        const call = code.body.row(maker).operation;
        if (!is<Call>(call) || !is<Id<ExternalKey>>(call.target) || call.result === null) {
            continue;
        }
        const result = code.body.slot(call.result);
        if (!result.content.owned() || !program.types.kind(result.type).same(kindSequence)) {
            continue;
        }
        if (!staysInside(program, code, outline, maker)) {
            continue;
        }
        const holders = reachedSlots(code, call.result, false);
        if (!holds(holders, slot)) {
            continue;
        }
        const fillers = new Fillers(code.body);
        for (let j: uint32 = 0; j < holders.count(); j += 1) {
            if (holders.at(j) !== 0 && fillers.source(new Id<Slot>(j)) === null) {
                return false;
            }
        }
        let loop: OperationId | null = null;
        for (let j: uint32 = 0; j < code.body.operationCount(); j += 1) {
            const id = new Id<OperationRow>(j);
            if (!code.reached(id) || !is<Loop>(code.body.row(id).operation)) {
                continue;
            }
            const request = code.request(id);
            if (request === null || !code.reached(request)) {
                continue;
            }
            const step = code.body.row(request).operation;
            if (!is<Advance>(step) || !is<Produce>(step.item) || !holds(holders, step.source)) {
                continue;
            }
            if (loop !== null || step.item.waits) {
                return false;
            }
            loop = id;
        }
        if (loop === null) {
            return false;
        }
        for (let j: uint32 = 0; j < code.body.operationCount(); j += 1) {
            const id = new Id<OperationRow>(j);
            if (code.reached(id) && suspends(code.body.row(id).operation) && outline.contains(loop, id)) {
                return false;
            }
        }
        return true;
    }
    return false;
}

class SlowSearch {
    private seenBodies: Uint32Vector;
    private seenTypes: Uint32Vector;
    private seenValues: Uint32Vector;
    private readonly contents: TypeContents;
    private readonly known: SlowOutside;

    constructor(program: Program) {
        this.seenBodies = zeros(new BodyList(program).count);
        this.seenTypes = zeros(program.types.count());
        this.seenValues = zeros(program.types.count());
        this.contents = new TypeContents(program);
        this.known = new SlowOutside(program, null);
    }

    body(this: mut<SlowSearch>, program: Program, body: uint32): boolean {
        if (this.seenBodies.at(body) !== 0) {
            return false;
        }
        this.seenBodies.replace(body, 1);
        const bodies = new BodyList(program);
        if (bodies.form(program, body).waits) {
            return true;
        }
        const code = bodies.code(program, body);
        for (let position: uint32 = 0; position < code.releaseCount(); position += 1) {
            const step = code.release(new Id<Release>(position));
            if (step.plain) {
                continue;
            }
            if (nativeWalk(program, code, wholeSlot(code.body, step.place))) {
                if (this.nativeRelease(program)) {
                    return true;
                }
            } else if (this.release(program, code.body.place(step.place).type)) {
                return true;
            }
        }
        const rows: borrow<BodyRows> = code.body.rows;
        for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
            const operation = rows.operations.at(new Id<OperationRow>(position)).operation;
            if (!code.reached(new Id<OperationRow>(position))) {
                continue;
            }
            if (is<Await | Background>(operation)) {
                return true;
            }
            if (is<Advance>(operation) && is<Produce>(operation.item)) {
                if (!nativeWalk(program, code, operation.source) || this.nativeRelease(program)) {
                    return true;
                }
            }
            if (is<Yield>(operation)) {
                const value = operation.value;
                if (
                    is<Id<Slot>>(value) &&
                    rows.slots.at(value).content.owned() &&
                    this.release(program, rows.slots.at(value).type)
                ) {
                    return true;
                }
            }
            if (is<Call>(operation) && this.call(program, rows, operation)) {
                return true;
            }
        }
        return false;
    }

    release(this: mut<SlowSearch>, program: Program, type: TypeId): boolean {
        if (this.seenTypes.at(type.position) !== 0) {
            return false;
        }
        this.seenTypes.replace(type.position, 1);
        const kind = program.types.kind(type);
        if (kind.same(kindTask) || kind.same(kindSequence) || kind.same(kindAsyncSequence)) {
            return true;
        }
        if (kind.same(kindCallable) || kind.same(kindInterface)) {
            return this.held(program, type);
        }
        const layout = program.rows.classLayout(type);
        if (
            layout !== null &&
            layout.form.category !== null &&
            (layout.form.external === null || this.nativeRelease(program))
        ) {
            return true;
        }
        for (let position: uint32 = 0; position < program.rows.cleanups.count(); position += 1) {
            const cleanup = program.rows.cleanups.at(new Id<Cleanup>(position));
            if (!cleanup.type.same(type)) {
                continue;
            }
            if (cleanup.hook !== null && this.body(program, new BodyList(program).instance(cleanup.hook))) {
                return true;
            }
            for (let part: uint32 = 0; part < cleanup.parts.count; part += 1) {
                if (this.release(program, partType(program.rows.parts.at(program.rows.pool.at(cleanup.parts, part))))) {
                    return true;
                }
            }
        }
        return false;
    }

    private nativeRelease(this: mut<SlowSearch>, program: Program): boolean {
        const kept = new SlowOutside(program, this.known);
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (!kept.supplies(type)) {
                continue;
            }
            if (this.release(program, type)) {
                return true;
            }
            if (program.types.kind(type).same(kindCallable) && this.value(program, type)) {
                return true;
            }
            const layout = program.rows.interfaceLayout(type);
            if (layout === null) {
                continue;
            }
            for (let slot: uint32 = 0; slot < layout.requirements.count; slot += 1) {
                if (this.requirement(program, type, slot)) {
                    return true;
                }
            }
        }
        return false;
    }

    private calls(type: TypeId): boolean {
        return this.contents.functions(type) || this.contents.interfaces(type);
    }

    private external(this: mut<SlowSearch>, program: Program, target: ExternalId): boolean {
        const external = program.rows.externals.at(target);
        const signature = external.signature;
        if (this.gives(program, signature.result)) {
            return true;
        }
        for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
            const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, position));
            if (input.content.owned() && this.release(program, input.type)) {
                return true;
            }
            if (!this.calls(input.type)) {
                continue;
            }
            if (!program.types.kind(input.type).same(kindCallable) || !input.content.owned()) {
                return true;
            }
            const rule = external.rules.input(position);
            if (!rule.calls.foreign && (!rule.calls.stated || rule.calls.later || rule.retained)) {
                return true;
            }
            if (this.value(program, input.type)) {
                return true;
            }
        }
        return false;
    }

    private call(this: mut<SlowSearch>, program: Program, rows: BodyRows, call: Call): boolean {
        const target = call.target;
        if (is<Id<InstanceKey>>(target)) {
            return this.body(program, new BodyList(program).instance(target));
        }
        if (is<Id<ExternalKey>>(target)) {
            return this.external(program, target);
        }
        if (is<ValueTarget>(target)) {
            return this.value(program, slowType(program, rows, target.callee));
        }
        if (is<SlotTarget>(target)) {
            return this.requirement(
                program,
                slowType(program, rows, rows.taken.at(rows.pool.at(call.inputs, 0))),
                target.position,
            );
        }
        if (!is<MachineTarget>(target)) {
            return true;
        }
        const clone = cloneOf(target.operation);
        if (clone !== null && this.body(program, new BodyList(program).instance(clone))) {
            return true;
        }
        const element = releasedElement(program.types, call.target);
        return element !== null && this.release(program, element);
    }

    // Every function of the program that has this type.
    value(this: mut<SlowSearch>, program: Program, type: TypeId | null): boolean {
        if (type === null || this.seenValues.at(type.position) !== 0) {
            return false;
        }
        this.seenValues.replace(type.position, 1);
        if (this.known.gives(type)) {
            return true;
        }
        const bodies = new BodyList(program);
        for (let row: uint32 = 0; row < program.rows.constants.count(); row += 1) {
            const constant = program.rows.constants.at(new Id<Constant>(row));
            if (!is<CallableConstant>(constant) || !constant.type.same(type)) {
                continue;
            }
            const target = constant.target;
            if (is<Id<InstanceKey>>(target) ? this.body(program, target.position) : this.external(program, target)) {
                return true;
            }
        }
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const rows: borrow<BodyRows> = bodies.code(program, body).body.rows;
            for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
                const operation = rows.operations.at(new Id<OperationRow>(position)).operation;
                if (!is<ClosureBuild>(operation) || !rows.slots.at(operation.result).type.same(type)) {
                    continue;
                }
                if (this.body(program, bodies.closure(operation.body))) {
                    return true;
                }
            }
        }
        return false;
    }

    // The functions of all classes at this position.
    requirement(this: mut<SlowSearch>, program: Program, type: TypeId | null, slot: uint32): boolean {
        if (type === null) {
            return false;
        }
        if (this.known.gives(type)) {
            return true;
        }
        for (let row: uint32 = 0; row < program.rows.deliveries.count(); row += 1) {
            const delivery = program.rows.deliveries.at(new Id<DeliveryKey>(row));
            if (
                delivery.seen.same(type) &&
                this.body(program, program.rows.pool.at(delivery.functions, slot).position)
            ) {
                return true;
            }
        }
        return false;
    }

    // What the functions of this type own, or the classes behind this interface.
    private held(this: mut<SlowSearch>, program: Program, type: TypeId): boolean {
        if (this.known.gives(type)) {
            return true;
        }
        for (let row: uint32 = 0; row < program.rows.deliveries.count(); row += 1) {
            const delivery = program.rows.deliveries.at(new Id<DeliveryKey>(row));
            if (delivery.seen.same(type) && this.release(program, delivery.concrete)) {
                return true;
            }
        }
        const bodies = new BodyList(program);
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const rows: borrow<BodyRows> = bodies.code(program, body).body.rows;
            for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
                const arrow = rows.operations.at(new Id<OperationRow>(position)).operation;
                if (!is<ClosureBuild>(arrow) || !rows.slots.at(arrow.result).type.same(type)) {
                    continue;
                }
                for (let capture: uint32 = 0; capture < arrow.captures.count; capture += 1) {
                    const value = rows.captures.at(rows.pool.at(arrow.captures, capture)).value;
                    if (
                        is<Id<Slot>>(value) &&
                        rows.slots.at(value).content.owned() &&
                        this.release(program, rows.slots.at(value).type)
                    ) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    // Whether a value of the type owns a task: one step after the other, until nothing is new.
    private gives(program: Program, type: TypeId): boolean {
        let marks = zeros(program.types.count());
        for (let position: uint32 = 0; position < marks.count(); position += 1) {
            const kind = program.types.kind(new Id<TypeRow>(position));
            if (kind.same(kindTask) || kind.same(kindAsyncSequence)) {
                marks.replace(position, 1);
            }
        }
        const owned = this.contents.owned();
        let grows = true;
        while (grows) {
            grows = false;
            for (let part: uint32 = 0; part < marks.count(); part += 1) {
                if (marks.at(part) === 0) {
                    continue;
                }
                for (let edge = owned.first(part); edge !== 0; edge = owned.next(edge)) {
                    if (marks.at(owned.target(edge)) !== 0) {
                        continue;
                    }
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

export function slowValue(program: Program, type: uint32): boolean {
    if (!program.types.kind(new Id<TypeRow>(type)).same(kindCallable)) {
        return false;
    }
    let search = new SlowSearch(program);
    return search.value(program, new Id<TypeRow>(type));
}
export function slowRequirement(program: Program, type: uint32, slot: uint32): boolean {
    let search = new SlowSearch(program);
    return search.requirement(program, new Id<TypeRow>(type), slot);
}

function holds(marks: Uint32Vector, value: Id<Slot> | null): boolean {
    return value !== null && marks.at(value.position) !== 0;
}

function slotOf(value: Taken): Id<Slot> | null {
    return is<Id<Slot>>(value) ? value : null;
}

// Whether the place begins at a marked slot.
function begins(rows: BodyRows, place: PlaceId, marks: Uint32Vector): boolean {
    const root = rows.places.at(place).root;
    return is<Id<Slot>>(root) && holds(marks, root);
}

// One for each slot that the whole value of the slot can go to. With `lent` also the loans for change of them.
function reachedSlots(code: Verified, slot: SlotId, lent: boolean): Uint32Vector {
    const rows: borrow<BodyRows> = code.body.rows;
    let marks = zeros(rows.slots.count());
    marks.replace(slot.position, 1);
    let grows = true;
    while (grows) {
        grows = false;
        for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
            const id = new Id<OperationRow>(position);
            if (!code.reached(id)) {
                continue;
            }
            const operation = rows.operations.at(id).operation;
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
            if (to === null || !holds(marks, from) || marks.at(to.position) !== 0) {
                continue;
            }
            marks.replace(to.position, 1);
            grows = true;
        }
    }
    return move(marks);
}

// Whether the operation takes one of the marked slots to where it is not known.
function takesAway(rows: BodyRows, operation: Operation, marks: Uint32Vector): boolean {
    if (is<Widen | Await | Advance | Borrow>(operation)) {
        return false;
    }
    if (is<Write>(operation) && wholeSlot(rows, operation.place) !== null) {
        return false;
    }
    if (is<Move>(operation)) {
        return wholeSlot(rows, operation.place) === null && begins(rows, operation.place, marks);
    }
    if (is<Copy>(operation)) {
        return begins(rows, operation.place, marks);
    }
    let inputs = new Inputs();
    inputs.read(rows, operation);
    for (let position: uint32 = 0; position < inputs.count(); position += 1) {
        const input = inputs.at(position);
        if (!input.taken || !holds(marks, input.slot)) {
            continue;
        }
        if (!is<Call>(operation)) {
            return true;
        }
        const target = operation.target;
        const callee = is<ValueTarget>(target)
            ? target.callee
            : is<SlotTarget>(target)
              ? rows.taken.at(rows.pool.at(operation.inputs, 0))
              : null;
        if (!is<Id<Slot>>(callee) || !callee.same(input.slot)) {
            return true;
        }
    }
    return false;
}

function innermostLoop(rows: BodyRows, outline: Outline, operation: OperationId): OperationId | null {
    let found: OperationId | null = null;
    for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
        const id = new Id<OperationRow>(position);
        if (!is<Loop>(rows.operations.at(id).operation) || !outline.contains(id, operation)) {
            continue;
        }
        if (found === null || outline.contains(found, id)) {
            found = id;
        }
    }
    return found;
}

// The locality question in part 24 section 3 concerns storage for an
// environment, an owned interface object or a producer frame.
function staysInside(program: Program, code: Verified, outline: Outline, id: OperationId): boolean {
    if (!code.reached(id)) {
        return false;
    }
    const rows: borrow<BodyRows> = code.body.rows;
    const operation = rows.operations.at(id).operation;
    const made = resultOf(operation);
    if (made === null) {
        return false;
    }
    if (is<Call>(operation)) {
        const kind = program.types.kind(rows.slots.at(made).type);
        if (!kind.same(kindTask) && !kind.same(kindSequence) && !kind.same(kindAsyncSequence)) {
            return false;
        }
    } else if (is<InterfaceBuild>(operation)) {
        if (!operation.access.owned()) {
            return false;
        }
    } else if (!is<ClosureBuild>(operation)) {
        return false;
    }
    const lent = reachedSlots(code, made, true);
    for (let position: uint32 = 0; position < lent.count(); position += 1) {
        if (lent.at(position) !== 0 && isResult(rows.slots.at(new Id<Slot>(position)))) {
            return false;
        }
    }
    for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
        const use = new Id<OperationRow>(position);
        if (code.reached(use) && takesAway(rows, rows.operations.at(use).operation, lent)) {
            return false;
        }
    }
    const loop = innermostLoop(rows, outline, id);
    if (loop === null) {
        return true;
    }
    const holders = reachedSlots(code, made, false);
    for (let position: uint32 = 0; position < holders.count(); position += 1) {
        if (holders.at(position) === 0) {
            continue;
        }
        const block = outline.scope(rows.slots.at(new Id<Slot>(position)).scope);
        if (block === 0) {
            return false;
        }
        const scope = new Id<OperationRow>(outline.owner(block) - 1);
        if (!scope.same(loop) && !outline.contains(loop, scope)) {
            return false;
        }
    }
    return true;
}

export function slowStays(program: Program, body: uint32): Uint32Vector {
    const code = new BodyList(program).code(program, body);
    const rows: borrow<BodyRows> = code.body.rows;
    const outline = new Outline(code.body);
    let marks = zeros(rows.operations.count());
    for (let position: uint32 = 0; position < marks.count(); position += 1) {
        if (staysInside(program, code, outline, new Id<OperationRow>(position))) {
            marks.replace(position, 1);
        }
    }
    return move(marks);
}

export function marked(marks: Uint32Vector, position: uint32): boolean {
    return marks.at(position) !== 0;
}

// The body whose frame could lie in the caller, by everything except the circles.
export function slowCallee(program: Program, body: uint32, operation: uint32): uint32 | null {
    const bodies = new BodyList(program);
    const code = bodies.code(program, body);
    const rows: borrow<BodyRows> = code.body.rows;
    const id = new Id<OperationRow>(operation);
    // A call with no entry cannot contribute an edge, even when its result would stay in the caller.
    if (!code.reached(id)) {
        return null;
    }
    const call = rows.operations.at(id).operation;
    if (!is<Call>(call) || call.result === null) {
        return null;
    }
    const target = bodyOfTarget(call.target);
    if (target === null) {
        return null;
    }
    const callee = is<Id<InstanceKey>>(target) ? bodies.instance(target) : bodies.closure(target);
    const form = bodies.form(program, callee);
    if ((!form.waits && !form.yields) || !staysInside(program, code, new Outline(code.body), id)) {
        return null;
    }
    const holders = reachedSlots(code, call.result, false);
    const fillers = new Fillers(rows);
    for (let position: uint32 = 0; position < holders.count(); position += 1) {
        if (holders.at(position) !== 0 && fillers.source(new Id<Slot>(position)) === null) {
            return null;
        }
    }
    if (form.yields) {
        return callee;
    }
    for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
        const at = new Id<OperationRow>(i);
        if (!code.reached(at)) {
            continue;
        }
        const op = rows.operations.at(at).operation;
        const live = code.live(at);
        for (let j: uint32 = 0; j < live.count; j += 1) {
            const root = rows.places.at(code.livePlace(code.at(live, j)).place).root;
            if (!is<Id<Slot>>(root) || !holds(holders, root)) {
                continue;
            }
            if (!is<Await>(op) || !is<Id<Slot>>(op.task) || !root.same(op.task)) {
                return null;
            }
        }
    }
    return callee;
}
