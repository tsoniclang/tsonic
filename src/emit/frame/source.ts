import { ElementUses } from "@core/bodies/element-uses";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Block } from "@core/storage/block";
import type { Body, BodyRows } from "@core/bodies/body";
import { type EdgeWay, wayClosed } from "@core/bodies/edge";
import { Widen } from "@core/operations/build";
import { Fillers } from "@core/bodies/fillers";
import { Call } from "@core/operations/call";
import { frameBody, makerOf } from "@program/targets/frames";
import { Await, Protect } from "@core/operations/control";
import { taskForm, type BodyForm } from "@core/bodies/function";
import { resultOf, returnedTo } from "@core/bodies/inputs";
import type { OperationId } from "@core/operations/operation";
import { FieldStep, type Place, type PlaceId, SharedStep, TargetStep } from "@core/storage/place";
import { Either, type ReleaseStep } from "@core/bodies/release";
import { InputSlot, type Slot, type SlotId, SlotUse, temporarySlot } from "@core/storage/slot";
import { Borrow, Copy, Move, Pin } from "@core/operations/transfer";
import type { Verified } from "@core/bodies/verified";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { lateNesting, type Nesting } from "@program/reads/nesting";
import type { Program } from "@program/rows/program";
import { kindArray, kindCallable, kindList } from "@types/domains/domains";
import type { Layout } from "../../layout/layout.js";
import { plainType } from "../../layout/shape.js";
import { absence } from "../../layout/union.js";
import { constructed } from "../../selection/constructors.js";

function temporary(rows: BodyRows, slot: SlotId): boolean {
    const role = rows.slots.at(slot).role;
    return is<SlotUse>(role) && role.same(temporarySlot);
}

// Whether two places are the same field of the same slot.
function sameField(rows: BodyRows, one: PlaceId, other: PlaceId): boolean {
    const first = rows.places.at(one);
    const second = rows.places.at(other);
    const root = second.root;
    if (!is<Id<Slot>>(root) || !is<Id<Slot>>(first.root) || !root.same(first.root) || first.steps.count !== second.steps.count) return false;
    for (let position: uint32 = 0; position < first.steps.count; position += 1) {
        const left = rows.steps.at(rows.pool.at(first.steps, position));
        const right = rows.steps.at(rows.pool.at(second.steps, position));
        if (!is<FieldStep>(left) || !is<FieldStep>(right) || left.position !== right.position) return false;
    }
    return true;
}

// The body that is translated, with the answers about its slots. Nothing here changes.
export class Source {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly code: borrow<Verified, code>;
    // The number of the body in `BodyList`, and whether the loop of the thread is its first input.
    readonly body: uint32;
    readonly looped: boolean;
    readonly form: BodyForm;
    private readonly tasks: Uint32Vector;
    // The object that a constructor makes, or null.
    readonly object: SlotId | null;
    readonly elements: ElementUses;
    private readonly nesting: Nesting;
    // One more than the place named by a loan or an implicit copy that the call only reads, or zero.
    private names: Uint32Vector;
    // Temporaries in such places.
    private kept: Uint32Vector;
    // The `try` with a handler that a way out leaves with releases further out that can fail.
    private crossings: Uint32Vector;
    // Temporaries that a union takes over.
    private arms: Uint32Vector;
    // Results of a `Pin`. They hold nothing.
    private pins: Uint32Vector;
    // Results that are `null` and become a union. What gives them is a statement, and the union needs no value.
    private nulls: Uint32Vector;
    // Fields that a move leaves empty.
    private holes: IdList<Place>;

    constructor(program: Program, layout: Layout, code: Verified, body: uint32) {
        const count = code.body.rows.slots.count();
        this.program = program;
        this.layout = layout;
        this.code = code;
        this.body = body;
        this.looped = layout.looped(body);
        this.form = layout.bodies.form(program, body);
        this.tasks = this.form.waits ? producers(program, layout, code) : zeros(0);
        this.object = constructed(code.body);
        this.elements = new ElementUses(code);
        this.nesting = lateNesting(layout.contents, code);
        this.names = zeros(count);
        this.kept = zeros(count);
        this.arms = zeros(count);
        this.crossings = zeros(code.body.rows.operations.count());
        this.pins = zeros(count);
        this.nulls = zeros(count);
        this.holes = new IdList<Place>();
        for (let position: uint32 = 0; position < code.facts.releases.count(); position += 1) this.end(new Id<ReleaseStep>(position));
        const writes = resultCounts(code);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.rows.operations.at(id).operation;
            // Mojo follows the rest of a value only in a variable.
            if (is<Move>(operation)) this.keep(operation.place);
            if (is<Borrow>(operation)) this.stand(operation.place, false);
            else if (is<Copy>(operation)) {
                this.stand(operation.place, true);
                if (code.facts.spare.at(id)) this.name(code.body.rows, operation.place, operation.result, true);
            }
            if (is<Widen>(operation) && is<Id<Slot>>(operation.value)) this.widen(operation, operation.value);
            // A sequence comes back into its slot.
            const back = returnedTo(operation);
            if (back !== null) this.kept.replace(back.position, 1);
            if (is<Pin>(operation)) this.pins.replace(operation.result.position, 1);
            else if (is<Borrow>(operation) && writes.at(operation.result.position) === 1) this.name(code.body.rows, operation.place, operation.result, false);
        }
    }

    private widen(this: mut<Source>, operation: Widen, value: SlotId): void {
        this.arms.replace(value.position, 1);
        // An owned union needs the payload, even if a call only reads the union later.
        if (this.slot(value).content.owned()) this.names.replace(value.position, 0);
        if (absence(this.program, operation.from) && temporary(this.code.body.rows, value)) this.nulls.replace(value.position, 1);
    }

    // While the loan is there, nothing replaces the place or something around it. So a way with only fields and inputs
    // leads to the same place at each use.
    private name(this: mut<Source>, rows: BodyRows, place: PlaceId, result: SlotId, copied: boolean): void {
        const root = rows.places.at(place).root;
        if (!is<Id<Slot>>(root) || !temporary(rows, result) || !this.fixed(rows, place, root, copied)) return;
        if (!copied && this.nesting.nests(result)) {
            // A call can address the function directly. Keep its loan as a name until the call decides.
            if (rows.places.at(place).steps.count !== 0 || !this.program.types.kind(this.slot(result).type).same(kindCallable)) return;
        }
        this.names.replace(result.position, place.position + 1);
        if (temporary(rows, root)) this.kept.replace(root.position, 1);
    }

    // The owner of a loan needs a variable, and so does a list or an array of which an element is read: Mojo does not know the
    // type of its literal there.
    private stand(this: mut<Source>, id: PlaceId, copies: boolean): void {
        const root = this.code.body.rows.places.at(id).root;
        if (!is<Id<Slot>>(root)) return;
        if (this.shared(id)) this.kept.replace(root.position, 1);
        const row = this.slot(root);
        if (!row.content.owned() || plainType(this.program, row.type)) return;
        const kind = this.program.types.kind(row.type);
        if (!copies || kind.same(kindArray) || kind.same(kindList)) this.kept.replace(root.position, 1);
    }

    // Whether the place has a field of every member of a union, which is a question and two places.
    private shared(id: PlaceId): boolean {
        const steps = this.code.body.rows.places.at(id).steps;
        for (let position: uint32 = 0; position < steps.count; position += 1) {
            if (is<SharedStep>(this.code.body.rows.steps.at(this.code.body.rows.pool.at(steps, position)))) return true;
        }
        return false;
    }

    // A planned release of a type without a hook. The nesting of the shared compiler does not see it.
    private end(this: mut<Source>, id: Id<ReleaseStep>): void {
        const step = this.code.facts.releases.at(id);
        if (is<Either>(step) || !step.plain || !this.layout.releasing.has(step.type)) return;
        const root = this.code.body.rows.places.at(step.place).root;
        if (is<Id<Slot>>(root)) this.kept.replace(root.position, 1);
    }

    private keep(this: mut<Source>, id: PlaceId): void {
        const place = this.code.body.rows.places.at(id);
        const root = place.root;
        if (place.steps.count === 0 || !is<Id<Slot>>(root)) return;
        this.kept.replace(root.position, 1);
        this.holes.append(id);
    }

    // Whether a write without a planned release finds nothing in the place. Of an owner from which the body moves a field, the
    // plan names all that a write releases.
    hole(id: PlaceId): boolean {
        for (let position: uint32 = 0; position < this.holes.count(); position += 1) {
            if (sameField(this.code.body.rows, this.holes.at(position), id)) return true;
        }
        return false;
    }

    private fixed(rows: BodyRows, id: PlaceId, root: SlotId, copied: boolean): boolean {
        const steps = rows.places.at(id).steps;
        const input = is<InputSlot>(rows.slots.at(root).role) || this.names.at(root.position) !== 0;
        for (let position: uint32 = 0; position < steps.count; position += 1) {
            const step = rows.steps.at(rows.pool.at(steps, position));
            if (is<TargetStep>(step) && (copied || (position === 0 && input))) continue;
            if (!is<FieldStep>(step)) return false;
        }
        return true;
    }

    // A temporary that is a field of the frame is not written where it is used.
    hold(this: mut<Source>, slot: SlotId): void { this.kept.replace(slot.position, 1); }

    cross(this: mut<Source>, id: OperationId): void { this.crossings.replace(id.position, 1); }
    crossed(id: OperationId): boolean { return this.crossings.at(id.position) !== 0; }
    // Whether the ways out of the body of this `try` go on behind it.
    guards(id: OperationId): boolean {
        const operation = this.code.body.rows.operations.at(id).operation;
        return is<Protect>(operation) && (operation.finalizer !== null || this.crossed(id));
    }

    // An ordinary jump can wait at a handler. A close passes it without resuming.
    defers(id: OperationId, way: EdgeWay): boolean {
        return this.guards(id) && (!way.same(wayClosed) || !this.crossed(id));
    }

    holds(slot: SlotId): boolean { return this.kept.at(slot.position) !== 0; }
    // A synchronous forwarder has no frame of its own.
    taskBody(task: SlotId): uint32 | null {
        const number = this.tasks.at(task.position);
        return number === 0 ? null : number - 1;
    }

    // Whether the body has a frame.
    suspends(): boolean { return this.form.waits || this.form.yields; }

    slot(id: SlotId): borrow<Slot, this> { return this.code.body.rows.slots.at(id); }
    place(id: PlaceId): borrow<Place, this> { return this.code.body.rows.places.at(id); }

    wanted(id: SlotId): string | null {
        const name = this.slot(id).name;
        return name === null ? null : name.text;
    }

    // Whether the value of a temporary is written where it is used.
    nested(id: SlotId): boolean {
        return this.nesting.nests(id) && this.kept.at(id.position) === 0 && this.names.at(id.position) === 0
            && this.pins.at(id.position) === 0 && this.nulls.at(id.position) === 0;
    }

    // The place this slot names, or null.
    named(id: SlotId): PlaceId | null {
        const place = this.names.at(id.position);
        return place === 0 ? null : new Id<Place>(place - 1);
    }

    empty(id: SlotId): boolean { return this.nulls.at(id.position) !== 0; }
    pin(id: SlotId): boolean { return this.pins.at(id.position) !== 0; }
    // An owned union takes its payload by value. Otherwise the verifier decides.
    spare(id: OperationId, result: SlotId): boolean {
        return this.code.facts.spare.at(id) && this.arms.at(result.position) === 0;
    }
    // Whether nobody uses what the operation computes.
    spared(id: OperationId): boolean { return this.nesting.spares(id); }
    // Whether an error can come out of the operation, also of a release.
    fails(id: OperationId): boolean { return this.layout.raising.operation(this.body, id); }
    // Whether one can leave the block.
    leaks(block: Block): boolean { return this.layout.raising.block(this.code, this.body, block); }
    completes(id: OperationId): boolean { return this.code.facts.operations.at(id).completes; }
}

function resultCounts(code: Verified): Uint32Vector {
    const body: borrow<Body> = code.body;
    let counts = zeros(body.rows.slots.count());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const result = resultOf(body.rows.operations.at(id).operation);
        if (result === null) continue;
        const count = counts.at(result.position) + 1;
        counts.replace(result.position, count);
    }
    return move(counts);
}

// Only a call with a known frame type can deliver and free its frame directly.
function producers(program: Program, layout: Layout, code: Verified): Uint32Vector {
    const rows: borrow<BodyRows> = code.body.rows;
    const fillers = new Fillers(rows);
    let tasks = zeros(rows.slots.count());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = rows.operations.at(id).operation;
        if (!is<Await>(op)) continue;
        const task = op.task;
        if (!is<Id<Slot>>(task)) continue;
        const made = makerOf(rows, fillers, task);
        if (made === null) continue;
        const call = rows.operations.at(made).operation;
        if (!is<Call>(call)) continue;
        const body = frameBody(program, layout.bodies, call);
        if (body !== null && layout.bodies.form(program, body).same(taskForm)) tasks.replace(task.position, body + 1);
    }
    return move(tasks);
}
