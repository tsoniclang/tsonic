import { chain, type Chain } from "@program/reads/chain";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { readSlot } from "../slots/access.js";
import { Handlers } from "../../layout/raising.js";
import { NoEnd } from "@core/storage/layout";
import type { TypeId } from "@types/rows/type-rows";
import type { Body } from "@core/bodies/body";
import { Widen } from "@core/operations/build";
import { nameCrossings } from "./projection.js";
import { Fillers } from "@core/bodies/fillers";
import { Call } from "@core/operations/call";
import { Stays } from "@program/targets/control/stays";
import { frameBody, makerOf } from "@program/targets/control/frames";
import { Advance, Await, Choose, Element, Loop, Protect } from "@core/operations/control";
import { taskForm, type BodyForm } from "@core/bodies/function";
import { resultOf, returnedTo } from "@core/bodies/inputs";
import type { OperationId } from "@core/operations/operation";
import { ElementStep, FieldStep, type Place, type PlaceId, SharedStep, TargetStep } from "@core/storage/place";
import { type Action, RunEnd } from "@core/bodies/release";
import { InputSlot, type Slot, type SlotId, SlotUse, temporarySlot } from "@core/storage/slot";
import { Borrow, Copy, Move, Pin } from "@core/operations/transfer";
import type { Verified } from "@core/bodies/verified";
import { type borrow, is, move, type mut, type origins, type uint32 } from "@platform/core";
import { guard } from "@program/reads/guard";
import { LoopBody } from "@core/bodies/release";
import { late, nesting, type Nesting, Site } from "@program/reads/nesting";
import type { Program } from "@program/rows/program";
import { kindArray, kindCallable, kindList, kindSequence } from "@types/domains/domains";
import { returnedPosition } from "../../selection/paths.js";
import type { ElementForm } from "../../selection/elements.js";
import type { Layout } from "../../layout/layout.js";
import { plainType } from "../../layout/shape.js";

function temporary(rows: Body, slot: SlotId): boolean {
    const role = rows.slot(slot).role;
    return is<SlotUse>(role) && role.same(temporarySlot);
}

// The body that is translated, with the answers about its slots. Nothing here changes.
class Placements {
    readonly nesting: Nesting;
    private nested: Uint32Vector;
    private places: Uint32Vector;

    constructor(code: Verified) {
        this.nesting = nesting(code, late);
        this.nested = zeros(code.body.slotCount());
        this.places = zeros(code.body.operationCount());
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const inputs = code.uses(id);
            for (let i: uint32 = 0; i < inputs.count; i += 1) {
                const use = code.use(code.at(inputs, i));
                const at = this.nesting.at(new Site(id, use.order));
                if (at === null) {
                    continue;
                }
                const original = at.original;
                if (original !== null) {
                    const via = original.via;
                    // The original place can supply the final read through a loan
                    // even when the producer must remain at its own position.
                    if (
                        via.count === 0 ||
                        (via.count === 1 && is<Borrow>(code.body.row(this.nesting.via(via, 0)).operation))
                    ) {
                        this.places.replace(original.copy.position, 1);
                    }
                }
                if (!at.here) {
                    continue;
                }
                // A switch test can come from Write, which has no result member.
                const slot = is<Choose>(code.body.row(id).operation)
                    ? readSlot(code, use)
                    : resultOf(code.body.row(at.producer).operation);
                if (slot !== null && temporary(code.body, slot)) {
                    this.nested.replace(slot.position, 1);
                }
            }
        }
    }

    here(slot: SlotId): boolean {
        return this.nested.at(slot.position) !== 0;
    }
    original(id: OperationId): boolean {
        return this.places.at(id.position) !== 0;
    }
}

export class Source {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly code: borrow<Verified, code>;
    readonly fillers: origins<Fillers, code>;
    readonly handlers: Handlers;
    // The number of the body in `BodyList`, and whether the loop of the thread is its first input.
    readonly body: uint32;
    readonly looped: boolean;
    visits: boolean;
    private requests: Uint32Vector;
    // The consuming entry of a synchronous producer has no resume points.
    running: boolean;
    readonly form: BodyForm;
    private readonly tasks: Uint32Vector;
    private localRecords: Uint32Vector;
    // The object that a constructor makes, or null.
    readonly object: SlotId | null;
    private readonly placements: Placements;
    // One more than the place named by a loan or an implicit copy that the call only reads, or zero.
    private names: Uint32Vector;
    // Temporaries in such places.
    private kept: Uint32Vector;
    // Temporaries that a union takes over.
    private arms: Uint32Vector;
    elements: ElementForm | null;
    method: boolean;
    returnsPosition: boolean;
    private forwards: Uint32Vector;
    // Results of a `Pin`. They hold nothing.
    private pins: Uint32Vector;
    // Results that are `null` and become a union. What gives them is a statement, and the union needs no value.
    private nulls: Uint32Vector;

    constructor(program: Program, layout: Layout, code: Verified, body: uint32) {
        const count = code.body.slotCount();
        this.program = program;
        this.layout = layout;
        this.code = code;
        this.handlers = new Handlers(code, layout.native, layout.demand, body);
        this.body = body;
        this.looped = layout.looped(body);
        this.running = false;
        this.form = layout.bodies.form(program, body);
        this.fillers = new Fillers(code.body);
        this.tasks = this.form.waits ? producers(program, layout, code, this.fillers) : zeros(0);
        this.object = this.form.receiver;
        this.placements = new Placements(code);
        this.names = zeros(count);
        this.kept = zeros(count);
        this.arms = zeros(count);
        this.elements = null;
        this.method = false;
        this.returnsPosition = false;
        this.forwards = zeros(0);
        this.pins = zeros(count);
        this.nulls = zeros(count);
        this.localRecords = zeros(0);
        this.visits = false;
        this.requests = zeros(0);
        for (let position: uint32 = 0; position < code.actionCount(); position += 1) {
            this.end(new Id<Action>(position));
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.row(id).operation;
            if (is<Loop>(operation) && layout.frames.walk(body, id, this.form.yields)) {
                this.visits = true;
            }
            // Mojo follows the rest of a value only in a variable.
            if (is<Move>(operation)) {
                this.keep(operation.place);
            }
            if (is<Borrow>(operation)) {
                this.stand(operation.place, false);
            } else if (is<Copy>(operation)) {
                this.stand(operation.place, true);
                if (this.placements.original(id)) {
                    this.name(code.body, operation.place, operation.result, true);
                }
            }
            if (is<Widen>(operation) && is<Id<Slot>>(operation.value)) {
                this.widen(id, operation.value);
            }
            if (is<Advance>(operation)) {
                this.kept.replace(operation.source.position, 1);
                const item = operation.item;
                if (is<Element>(item)) {
                    this.kept.replace(item.at.position, 1);
                }
            }
            if (
                is<Call>(operation) &&
                operation.result !== null &&
                this.localRecords.count() === 0 &&
                program.types.kind(code.body.slot(operation.result).type).same(kindSequence)
            ) {
                this.localRecords = containedInputs(program, code);
            }
            // A sequence comes back into its slot.
            const back = returnedTo(operation);
            if (back !== null) {
                this.kept.replace(back.position, 1);
            }
            if (is<Pin>(operation)) {
                this.pins.replace(operation.result.position, 1);
            } else if (is<Borrow>(operation) && this.fillers.loan(operation.result) !== null) {
                this.name(code.body, operation.place, operation.result, false);
            }
        }
        if (this.suspends()) {
            nameCrossings(code, this.fillers, this.names, this.kept);
        }
    }

    returnPositions(this: mut<Source>): void {
        this.returnsPosition = true;
        for (let id = this.code.nextReached(0); id !== null; id = this.code.nextReached(id.position + 1)) {
            const selected = returnedPosition(this.layout.selected, this.body, this.code, id);
            if (selected === null) {
                continue;
            }
            const result = selected.forward;
            if (result !== null) {
                if (this.forwards.count() === 0) {
                    this.forwards = zeros(this.code.body.slotCount());
                }
                this.forwards.replace(result.position, 1);
                this.names.replace(result.position, 0);
                this.kept.replace(result.position, 1);
                continue;
            }
            const from = this.code.body.row(selected.grant).operation;
            if (!is<Borrow>(from)) {
                continue;
            }
            const steps = this.code.body.place(from.place).steps;
            for (let i: uint32 = 1; i < steps.count; i += 1) {
                const step = this.code.body.step(this.code.body.at(steps, i));
                if (!is<ElementStep>(step) || !is<Id<Slot>>(step.index)) {
                    continue;
                }
                this.names.replace(step.index.position, 0);
                this.kept.replace(step.index.position, 1);
            }
        }
    }

    forwardsPosition(slot: SlotId | null): boolean {
        return slot !== null && this.forwards.count() !== 0 && this.forwards.at(slot.position) !== 0;
    }

    cases(choice: OperationId): Chain | null {
        return chain(this.program, this.code, this.placements.nesting, choice);
    }

    header(loop: OperationId): boolean {
        const answer = guard(this.code, this.placements.nesting, loop);
        return answer !== null && is<LoopBody>(answer.phase);
    }

    holdsInputs(call: OperationId): boolean {
        return this.localRecords.count() !== 0 && this.localRecords.at(call.position) !== 0;
    }

    requireRequests(this: mut<Source>, loop: OperationId): void {
        if (this.requests.count() === 0) {
            this.requests = zeros(this.code.body.operationCount());
        }
        this.requests.replace(loop.position, 1);
    }

    needsRequests(loop: OperationId): boolean {
        return this.requests.count() !== 0 && this.requests.at(loop.position) !== 0;
    }

    private widen(this: mut<Source>, id: OperationId, value: SlotId): void {
        this.arms.replace(value.position, 1);
        // An owned union needs the payload, even if a call only reads the union later.
        if (this.slot(value).content.owned()) {
            this.names.replace(value.position, 0);
        }
        const conversion = this.code.conversion(id);
        if (conversion.absent && conversion.possible.count === 1 && temporary(this.code.body, value)) {
            this.nulls.replace(value.position, 1);
        }
    }

    // While the loan is there, nothing replaces the place or something around it. So a way with only fields and inputs
    // leads to the same place at each use.
    private name(this: mut<Source>, rows: Body, place: PlaceId, result: SlotId, copied: boolean): void {
        const root = rows.place(place).root;
        if (!is<Id<Slot>>(root) || !temporary(rows, result) || !this.fixed(rows, place, root, copied)) {
            return;
        }
        if (!copied && this.placements.here(result)) {
            // A call can address the function directly. Keep its loan as a name until the call decides.
            if (
                rows.place(place).steps.count !== 0 ||
                !this.program.types.kind(this.slot(result).type).same(kindCallable)
            ) {
                return;
            }
        }
        this.names.replace(result.position, place.position + 1);
        if (temporary(rows, root)) {
            this.kept.replace(root.position, 1);
        }
    }

    // The owner of a loan needs a variable, and so does a list or an array of which an element is read: Mojo does not know the
    // type of its literal there.
    private stand(this: mut<Source>, id: PlaceId, copies: boolean): void {
        const root = this.code.body.place(id).root;
        if (!is<Id<Slot>>(root)) {
            return;
        }
        if (this.shared(id)) {
            this.kept.replace(root.position, 1);
        }
        const row = this.slot(root);
        if (!row.content.owned() || plainType(this.program, row.type)) {
            return;
        }
        const kind = this.program.types.kind(row.type);
        if (!copies || kind.same(kindArray) || kind.same(kindList)) {
            this.kept.replace(root.position, 1);
        }
    }

    // Whether the place has a field of every member of a union, which is a question and two places.
    private shared(id: PlaceId): boolean {
        const steps = this.code.body.place(id).steps;
        for (let position: uint32 = 0; position < steps.count; position += 1) {
            if (is<SharedStep>(this.code.body.step(this.code.body.at(steps, position)))) {
                return true;
            }
        }
        return false;
    }

    // Native storage can need a destructor even when the checked program
    // gives the copy no end. In that case Mojo must keep its own destructor.
    manual(type: TypeId): boolean {
        return this.layout.releasing.has(type) && !is<NoEnd>(this.program.cleanup(type));
    }

    // A planned release of a type without a hook. The nesting of the shared compiler does not see it.
    private end(this: mut<Source>, id: Id<Action>): void {
        const work = this.code.action(id).work;
        if (!is<RunEnd>(work)) {
            return;
        }
        const step = this.code.release(work.step);
        if (!step.plain || !this.layout.releasing.has(step.type)) {
            return;
        }
        const root = this.code.body.place(step.place).root;
        if (is<Id<Slot>>(root)) {
            this.kept.replace(root.position, 1);
        }
    }

    private keep(this: mut<Source>, id: PlaceId): void {
        const place = this.code.body.place(id);
        const root = place.root;
        if (place.steps.count === 0 || !is<Id<Slot>>(root)) {
            return;
        }
        this.kept.replace(root.position, 1);
    }

    private fixed(rows: Body, id: PlaceId, root: SlotId, copied: boolean): boolean {
        const steps = rows.place(id).steps;
        const input = is<InputSlot>(rows.slot(root).role) || this.names.at(root.position) !== 0;
        for (let position: uint32 = 0; position < steps.count; position += 1) {
            const step = rows.step(rows.at(steps, position));
            if (is<TargetStep>(step) && (copied || (position === 0 && input))) {
                continue;
            }
            if (!is<FieldStep>(step)) {
                return false;
            }
        }
        return true;
    }

    // A temporary that is a field of the frame is not written where it is used.
    // A prepared suffix must have its own value even if the original copy could have been a loan.
    materialize(this: mut<Source>, slot: SlotId): void {
        this.names.replace(slot.position, 0);
    }
    hold(this: mut<Source>, slot: SlotId): void {
        this.kept.replace(slot.position, 1);
    }

    // Whether the ways out of the body of this `try` go on behind it.
    guards(id: OperationId): boolean {
        const operation = this.code.body.row(id).operation;
        return is<Protect>(operation) && operation.finalizer !== null;
    }

    holds(slot: SlotId): boolean {
        return this.kept.at(slot.position) !== 0;
    }
    // A synchronous forwarder has no frame of its own.
    taskBody(task: SlotId): uint32 | null {
        const number = this.tasks.at(task.position);
        return number === 0 ? null : number - 1;
    }

    // Whether the body has a frame.
    suspends(): boolean {
        return !this.running && (this.form.waits || this.form.yields);
    }

    slot(id: SlotId): Slot {
        return this.code.body.slot(id);
    }
    place(id: PlaceId): Place {
        return this.code.body.place(id);
    }

    wanted(id: SlotId): string | null {
        const name = this.slot(id).name;
        return name === null ? null : name.text;
    }

    // Whether the value of a temporary is written where it is used.
    nested(id: SlotId): boolean {
        return (
            this.placements.here(id) &&
            this.kept.at(id.position) === 0 &&
            this.names.at(id.position) === 0 &&
            this.pins.at(id.position) === 0 &&
            this.nulls.at(id.position) === 0
        );
    }

    // The place this slot names, or null.
    named(id: SlotId): PlaceId | null {
        const place = this.names.at(id.position);
        return place === 0 ? null : new Id<Place>(place - 1);
    }

    empty(id: SlotId): boolean {
        return this.nulls.at(id.position) !== 0;
    }
    pin(id: SlotId): boolean {
        return this.pins.at(id.position) !== 0;
    }
    // An owned union takes its payload by value. Otherwise the verifier decides.
    spare(id: OperationId, result: SlotId): boolean {
        return this.placements.original(id) && this.arms.at(result.position) === 0;
    }
    // Whether nobody uses what the operation computes.
    spared(id: OperationId): boolean {
        return this.placements.nesting.spares(id);
    }
    fails(id: OperationId): boolean {
        return this.code.fails(id) && !this.layout.native.infallible(this.layout.demand, this.body, this.code, id);
    }
    completes(id: OperationId): boolean {
        return this.code.completes(id);
    }
}

// Only a call with a known frame type can deliver and free its frame directly.
function producers(program: Program, layout: Layout, code: Verified, fillers: Fillers): Uint32Vector {
    const rows: borrow<Body> = code.body;
    let tasks = zeros(rows.slotCount());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = rows.row(id).operation;
        if (!is<Await>(op)) {
            continue;
        }
        const task = op.task;
        if (!is<Id<Slot>>(task)) {
            continue;
        }
        const made = makerOf(rows, fillers, task);
        if (made === null) {
            continue;
        }
        const call = rows.row(made).operation;
        if (!is<Call>(call)) {
            continue;
        }
        const body = frameBody(program, layout.bodies, call);
        if (body !== null && layout.bodies.form(program, body).same(taskForm)) {
            tasks.replace(task.position, body + 1);
        }
    }
    return move(tasks);
}

// Fixed records carry no child activation, including in recursive calls.
function containedInputs(program: Program, code: Verified): Uint32Vector {
    const stays = new Stays(code);
    let local = zeros(code.body.operationCount());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (
            !is<Call>(op) ||
            op.result === null ||
            !program.types.kind(code.body.slot(op.result).type).same(kindSequence)
        ) {
            continue;
        }
        if (stays.inside(program, id)) {
            local.replace(id.position, 1);
        }
    }
    return move(local);
}
