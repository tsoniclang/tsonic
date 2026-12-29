import { loanForm } from "../../layout/loan.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { wholeSlot } from "@core/bodies/fillers";
import type { Body } from "@core/bodies/body";
import { Begin, ClosureBuild, Complete } from "@core/operations/build";
import { Call, ValueTarget } from "@core/operations/call";
import { type Exit, Leave, Protect, ReturnExit } from "@core/operations/control";
import { following, occupied, outstanding, readSlot } from "./access.js";
import { partSlots, resultOf, returnedTo } from "@core/bodies/inputs";
import type { ClosureKey } from "@core/storage/key";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Parts } from "@core/operations/parts";
import { ElementStep, type PlaceId } from "@core/storage/place";
import { Edge } from "@core/bodies/edge";
import { Returning, Value } from "@core/bodies/ways";
import { type Action, type Release, RunEnd, type ScopeExit, Select, type Waiting } from "@core/bodies/release";
import { InputSlot, isLocal, isResult, isTemporary, type Slot, type SlotId, SlotUse } from "@core/storage/slot";
import { Borrow, Copy, Write } from "@core/operations/transfer";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import type { Outline } from "@program/rows/outline";
import type { Projection } from "@program/targets/control/releases";
import { passes } from "../control/finalizer.js";
import { type Levels, Location } from "./level.js";
import type { Literals } from "./literal.js";
import { Mentions } from "./mention.js";
import { captureCount, nameOnly } from "../types/environment.js";
import type { Source } from "../frame/source.js";

// Finds for every slot whether it has a variable, and where that is declared: in the innermost block that contains every
// use, before the first of them.
export class Variables {
    // One more than the block, or zero, and the position there.
    private blocks: Uint32Vector;
    private positions: Uint32Vector;
    // One more than the first operation that writes, or zero, and whether the slot is declared there.
    private writers: Uint32Vector;
    private starts: Uint32Vector;
    private rewritten: Uint32Vector;
    private reads: Uint32Vector;
    // One for a result slot of which every write is followed by the return.
    private direct: Uint32Vector;
    // One for the error of a handler, which the `except` declares.
    private caught: Uint32Vector;
    // One for a temporary that is declared outside of the block that fills it.
    private spread: Uint32Vector;
    // Empty constructions and their initial installations without a native read.
    private empty: Uint32Vector;
    private environments: Uint32Vector;
    // Where each slot is used.
    mentions: Mentions;
    // Whether the operation does its part of a use after its point.
    private behind: boolean;

    constructor(source: Source, outline: Outline, levels: Levels, projection: Projection, literals: Literals) {
        const rows: borrow<Body> = source.code.body;
        const count = rows.slotCount();
        this.blocks = zeros(count);
        this.positions = zeros(count);
        this.writers = zeros(count);
        this.starts = zeros(count);
        this.rewritten = zeros(count);
        this.reads = zeros(count);
        this.direct = zeros(count);
        this.caught = zeros(count);
        this.spread = zeros(count);
        this.environments = zeros(0);
        this.empty = zeros(0);
        this.mentions = new Mentions();
        this.behind = false;
        const empty = this.operations(source, outline, levels, literals);
        for (let position: uint32 = 0; position < source.code.exitCount(); position += 1) {
            const exit = source.code.exit(new Id<ScopeExit>(position));
            const edge = source.code.start(exit.start).site;
            if (!is<Edge>(edge)) {
                continue;
            }
            // ResumeWaiting owns the interval after a finalizer at its own departure.
            const late = levels.operation(edge.operation);
            this.actions(source, levels, projection, exit, late);
        }
        const left = this.left(source, outline, levels);
        this.outlast(source, outline, levels, left);
        for (let position: uint32 = 0; position < count; position += 1) {
            if (this.first(source, levels, position)) {
                this.starts.replace(position, 1);
            }
        }
        this.results(source, outline);
        this.fixed(source, empty);
    }

    // A fixed call and the end of an empty environment do not read the value.
    private fixed(this: mut<Variables>, source: Source, empty: IdList<OperationRow>): void {
        const code: borrow<Verified> = source.code;
        for (let i: uint32 = 0; i < empty.count(); i += 1) {
            const id = empty.at(i);
            const op = code.body.row(id).operation;
            if (!is<ClosureBuild>(op) || this.returned(op.result)) {
                continue;
            }
            if (op.captures.count !== 0) {
                this.environment(source, id, op);
                continue;
            }
            if (this.read(op.result)) {
                if (!isTemporary(source.slot(op.result))) {
                    continue;
                }
                const next = following(code, id);
                if (next === null) {
                    continue;
                }
                const put = code.body.row(next).operation;
                if (!is<Write>(put) || !is<Id<Slot>>(put.value) || !put.value.same(op.result)) {
                    continue;
                }
                const place = source.place(put.place);
                const local = place.root;
                if (place.steps.count !== 0 || !is<Id<Slot>>(local) || !isLocal(source.slot(local))) {
                    continue;
                }
                if (this.read(local) || occupied(code, next)) {
                    continue;
                }
                if (this.empty.count() === 0) {
                    this.empty = zeros(code.body.operationCount());
                }
                this.empty.replace(next.position, 1);
            }
            if (this.empty.count() === 0) {
                this.empty = zeros(code.body.operationCount());
            }
            this.empty.replace(id.position, 1);
        }
    }

    // A temporary used only as the known callee of the next operation
    // cannot need a descriptor for a later call or an end. Reads above
    // include the release actions and the uses of any named loan.
    private environment(this: mut<Variables>, source: Source, id: OperationId, op: ClosureBuild): void {
        const slot = op.result;
        if (
            !isTemporary(source.slot(slot)) ||
            this.reads.at(slot.position) !== 1 ||
            this.rewritten.at(slot.position) !== 0
        ) {
            return;
        }
        if (
            source.suspends() ||
            source.layout.environments.block(op.body) ||
            source.layout.environments.once(op.body)
        ) {
            return;
        }
        const next = following(source.code, id);
        if (next === null) {
            return;
        }
        const call = source.code.body.row(next).operation;
        const target = is<Call>(call) ? source.layout.demand.target(source.body, next, call) : null;
        if (!is<ValueTarget>(target)) {
            return;
        }
        if (!is<Id<Slot>>(target.callee) || !target.callee.same(slot)) {
            return;
        }
        if (!is<Id<ClosureKey>>(target.known) || !target.known.same(op.body)) {
            return;
        }
        if (this.environments.count() === 0) {
            this.environments = zeros(source.code.body.slotCount());
        }
        this.environments.replace(slot.position, 1);
    }

    directEnvironment(slot: SlotId): boolean {
        return this.environments.count() !== 0 && this.environments.at(slot.position) !== 0;
    }

    noDescriptor(id: OperationId): boolean {
        return this.empty.count() !== 0 && this.empty.at(id.position) !== 0;
    }

    private operations(
        this: mut<Variables>,
        source: Source,
        outline: Outline,
        levels: Levels,
        literals: Literals,
    ): IdList<OperationRow> {
        let empty = new IdList<OperationRow>();
        const rows: borrow<Body> = source.code.body;
        for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
            const operation = rows.row(id).operation;
            const spot = levels.operation(id);
            if (is<ClosureBuild>(operation)) {
                empty.append(id);
            }
            const part = literals.has(id);
            // Assembly first defines the whole value at Complete, including copies with separate field homes.
            const receiver = source.object;
            if (is<Complete>(operation) && (receiver === null || !receiver.same(operation.object))) {
                this.write(levels, operation.object, id);
                continue;
            }
            if (is<Begin>(operation) && (receiver === null || !receiver.same(operation.result))) {
                continue;
            }
            // A named loan reads its place at the uses of the loan.
            if (is<Borrow>(operation) && source.named(operation.result) !== null) {
                continue;
            }
            if (is<Write>(operation)) {
                const slot = wholeSlot(rows, operation.place);
                if (slot !== null && source.named(slot) !== null) {
                    continue;
                }
            }
            const inputs = source.code.uses(id);
            this.behind = false;
            const object = part && is<Write>(operation) ? source.place(operation.place).root : null;
            const target = is<Call>(operation) ? source.layout.demand.target(source.body, id, operation) : null;
            const direct = is<ValueTarget>(target) && nameOnly(source, target);
            for (let input: uint32 = direct ? 1 : 0; input < inputs.count; input += 1) {
                const slot = readSlot(source.code, source.code.use(source.code.at(inputs, input)));
                if (slot === null) {
                    continue;
                }
                if (is<Leave>(operation) && is<ReturnExit>(operation.exit) && isResult(source.slot(slot))) {
                    continue;
                }
                if (object === null || !is<Id<Slot>>(object) || !object.same(slot)) {
                    this.use(source, levels, slot, spot);
                }
            }
            this.behind = true;
            const handler = is<Protect>(operation) ? operation.handler : null;
            if (handler !== null) {
                this.caught.replace(handler.error.position, 1);
            }
            const result = resultOf(operation);
            if (result !== null) {
                this.write(levels, result, id);
            }
            const back = returnedTo(operation);
            if (back !== null) {
                this.mention(levels, back, spot);
            }
            if (is<Leave>(operation)) {
                this.through(source, outline, levels, id, operation.exit);
            }
            if (is<Parts>(operation)) {
                this.fill(levels, partSlots(rows, operation), id);
            }
            if (!is<Write>(operation)) {
                continue;
            }
            const place = source.place(operation.place);
            const root = place.root;
            if (is<Id<Slot>>(root) && place.steps.count === 0) {
                this.write(levels, root, id);
            }
        }
        return move(empty);
    }

    // A result that passes a finalizer is there behind it.
    private through(
        this: mut<Variables>,
        source: Source,
        outline: Outline,
        levels: Levels,
        id: OperationId,
        exit: Exit,
    ): void {
        const value = is<ReturnExit>(exit) ? exit.value : null;
        if (value === null) {
            return;
        }
        let block = outline.spot(id).block;
        while (block !== 0) {
            const owner = new Id<OperationRow>(outline.owner(block) - 1);
            if (source.guards(owner) && !outline.last(block)) {
                this.mention(levels, value, levels.operation(owner));
            }
            block = outline.spot(owner).block;
        }
    }

    private fill(this: mut<Variables>, levels: Levels, slots: IdList<Slot>, id: OperationId): void {
        for (let position: uint32 = 0; position < slots.count(); position += 1) {
            this.write(levels, slots.at(position), id);
        }
    }

    // An empty closure has no native environment to fetch or destroy.
    // Only a local with no other reads may omit its binding altogether.
    private emptyClosure(source: Source, step: Release): SlotId | null {
        const place = source.place(step.place);
        const root = place.root;
        if (place.steps.count !== 0 || !is<Id<Slot>>(root) || !isLocal(source.slot(root))) {
            return null;
        }
        const known = source.code.end(step.place);
        if (known === null) {
            return null;
        }
        const closure = known.closure;
        return closure === null || captureCount(source.program, closure) === 0 ? root : null;
    }

    unusedEnd(source: Source, step: Release): boolean {
        const slot = this.emptyClosure(source, step);
        return slot !== null && !this.read(slot);
    }

    // A retained end extends the native lifetime through its interval, including both branches of Select.
    private actions(
        this: mut<Variables>,
        source: Source,
        levels: Levels,
        projection: Projection,
        exit: ScopeExit,
        spot: Location,
    ): void {
        this.behind = true;
        let pending = new IdList<Action>();
        const child = outstanding(source.code, exit.start);
        const first = exit.first;
        if (first !== null) {
            pending.append(first);
        }
        const after = exit.after;
        while (pending.count() !== 0) {
            const id = pending.pop();
            if (after !== null && after.same(id)) {
                continue;
            }
            const action = source.code.action(id);
            const next = action.then;
            if (next !== null) {
                pending.append(next);
            }
            if (!projection.work(id)) {
                continue;
            }
            const work = action.work;
            if (is<RunEnd>(work) && this.emptyClosure(source, source.code.release(work.step)) !== null) {
                continue;
            }
            if (is<Select>(work)) {
                const yes = work.yes;
                const no = work.no;
                if (yes !== null) {
                    pending.append(yes);
                }
                if (no !== null) {
                    pending.append(no);
                }
            }
            const inputs = source.code.uses(id);
            for (let i: uint32 = 0; i < inputs.count; i += 1) {
                const slot = readSlot(source.code, source.code.use(source.code.at(inputs, i)));
                if (slot !== null && (child === null || !child.same(slot))) {
                    this.use(source, levels, slot, spot);
                }
            }
        }
    }

    private mention(this: mut<Variables>, levels: Levels, slot: SlotId, spot: Location): void {
        this.mentions.add(slot, spot, this.behind);
        const block = this.blocks.at(slot.position);
        const joined =
            block === 0 ? spot : levels.join(new Location(block - 1, this.positions.at(slot.position)), spot);
        this.blocks.replace(slot.position, joined.block + 1);
        this.positions.replace(slot.position, joined.position);
    }

    // A loan that only names a place uses what is in that place.
    private use(this: mut<Variables>, source: Source, levels: Levels, slot: SlotId, spot: Location): void {
        const reads = this.reads.at(slot.position);
        if (reads < 2) {
            this.reads.replace(slot.position, reads + 1);
        }
        this.mention(levels, slot, spot);
        const named = source.named(slot);
        if (named !== null) {
            this.place(source, levels, named, spot);
        }
    }

    private place(this: mut<Variables>, source: Source, levels: Levels, id: PlaceId, spot: Location): void {
        const rows: borrow<Body> = source.code.body;
        const place = rows.place(id);
        const root = place.root;
        if (is<Id<Slot>>(root)) {
            this.use(source, levels, root, spot);
        }
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const step = rows.step(rows.at(place.steps, position));
            if (!is<ElementStep>(step)) {
                continue;
            }
            const index = step.index;
            if (is<Id<Slot>>(index)) {
                this.use(source, levels, index, spot);
            }
        }
    }

    private write(this: mut<Variables>, levels: Levels, slot: SlotId, id: OperationId): void {
        const spot = levels.operation(id);
        const first = this.writers.at(slot.position);
        if (first !== 0) {
            this.rewritten.replace(slot.position, 1);
        }
        if (first === 0 || spot.position < levels.operation(new Id<OperationRow>(first - 1)).position) {
            this.writers.replace(slot.position, id.position + 1);
        }
        this.mention(levels, slot, spot);
    }

    // One for each block out of which a loan goes, in a slot that is declared further out.
    private left(source: Source, outline: Outline, levels: Levels): Uint32Vector {
        const rows: borrow<Body> = source.code.body;
        let blocks = zeros(outline.count());
        for (let position: uint32 = 0; position < this.mentions.count(); position += 1) {
            const slot = this.mentions.slot(position);
            const row = rows.slot(slot);
            if (
                !this.mentions.behind(position) ||
                isResult(row) ||
                (row.content.owned() && !source.layout.reads(row.type))
            ) {
                continue;
            }
            const home = this.blocks.at(slot.position) - 1;
            for (let spot = this.mentions.spot(position); spot.block !== home; spot = levels.around(spot)) {
                blocks.replace(spot.block, 1);
            }
        }
        return move(blocks);
    }

    // A temporary that is lent there has to be there as long as the loan.
    private outlast(this: mut<Variables>, source: Source, outline: Outline, levels: Levels, left: Uint32Vector): void {
        for (let position: uint32 = 0; position < this.blocks.count(); position += 1) {
            const id = new Id<Slot>(position);
            const slot = source.slot(id);
            if (this.blocks.at(position) === 0 || !isTemporary(slot) || !slot.content.owned() || !source.holds(id)) {
                continue;
            }
            const limit = levels.scope(outline, slot.scope);
            let spot = new Location(this.blocks.at(position) - 1, this.positions.at(position));
            while (spot.block !== limit && left.at(spot.block) !== 0) {
                spot = levels.around(spot);
            }
            if (spot.block + 1 === this.blocks.at(position)) {
                continue;
            }
            this.spread.replace(position, 1);
            this.blocks.replace(position, spot.block + 1);
            this.positions.replace(position, spot.position);
        }
    }

    // Whether the slot is declared outside of the block that fills it, because a loan of it leaves the block.
    outlasts(slot: SlotId): boolean {
        return this.spread.at(slot.position) !== 0;
    }

    // Whether the first operation that writes the slot is where the slot is declared.
    private first(source: Source, levels: Levels, slot: uint32): boolean {
        if (this.writers.at(slot) === 0) {
            return false;
        }
        const id = new Id<OperationRow>(this.writers.at(slot) - 1);
        if (occupied(source.code, id)) {
            return false;
        }
        const written = levels.operation(id);
        return written.block + 1 === this.blocks.at(slot) && written.position === this.positions.at(slot);
    }

    private results(this: mut<Variables>, source: Source, outline: Outline): void {
        const rows: borrow<Body> = source.code.body;
        const late = delayed(source, outline);
        for (let position: uint32 = 0; position < rows.slotCount(); position += 1) {
            if (!isResult(rows.slot(new Id<Slot>(position)))) {
                continue;
            }
            if (this.reads.at(position) === 0 && late.at(position) === 0) {
                this.direct.replace(position, 1);
            }
            // The return reads it.
            this.reads.replace(position, 1);
        }
    }

    // Whether something uses the value after it was written.
    read(slot: SlotId): boolean {
        return this.reads.at(slot.position) !== 0;
    }

    // Whether the value is written in the `return`.
    returned(slot: SlotId): boolean {
        return this.direct.at(slot.position) !== 0;
    }

    // Whether the slot has a variable of its own. An input has the one of the function.
    declared(source: Source, slot: SlotId): boolean {
        return this.caught.at(slot.position) === 0 && !source.nested(slot) && this.held(source, slot);
    }

    // Whether something has to hold the value, also of a temporary.
    private held(source: Source, slot: SlotId): boolean {
        if (!is<SlotUse>(source.slot(slot).role) || this.returned(slot) || !this.read(slot)) {
            return false;
        }
        return !this.directEnvironment(slot) && source.named(slot) === null && !source.pin(slot);
    }

    // Whether the slot can be a field of a frame.
    lasting(source: Source, slot: SlotId): boolean {
        if (is<InputSlot>(source.slot(slot).role)) {
            return true;
        }
        return this.held(source, slot) && (this.caught.at(slot.position) !== 0 || this.at(slot) !== null);
    }

    // Whether the variable is declared together with its first value.
    begins(slot: SlotId): boolean {
        return this.starts.at(slot.position) !== 0;
    }
    // Whether this operation gives it that value.
    beginsAt(slot: SlotId, id: OperationId): boolean {
        return this.begins(slot) && this.writers.at(slot.position) === id.position + 1;
    }

    // A fixed initialization creates an alias. A subsequent write through it is not a new definition.
    reference(source: Source, slot: SlotId): boolean {
        if (!this.begins(slot) || this.rewritten.at(slot.position) !== 0) {
            return false;
        }
        const row = source.slot(slot);
        if (row.content.owned() || !(isLocal(row) || isTemporary(row))) {
            return false;
        }
        if (loanForm(source.program, row.type, row.content.mutable()).whole) {
            return false;
        }
        const id = new Id<OperationRow>(this.writers.at(slot.position) - 1);
        return is<Borrow | Copy | Write>(source.code.body.row(id).operation) && !source.fails(id);
    }

    // A slot from the list of mentions has a declaration point.
    home(slot: SlotId): Location {
        return new Location(this.blocks.at(slot.position) - 1, this.positions.at(slot.position));
    }

    // Null for a slot that no operation mentions.
    at(slot: SlotId): Location | null {
        const block = this.blocks.at(slot.position);
        return block === 0 ? null : this.home(slot);
    }
}

// The slots with a write that is not followed by the return of this slot, or with a finalizer in between.
function delayed(source: Source, outline: Outline): Uint32Vector {
    const rows: borrow<Body> = source.code.body;
    let result = zeros(rows.slotCount());
    for (let position: uint32 = 0; position < source.code.waitingCount(); position += 1) {
        const reason = source.code.waiting(new Id<Waiting>(position)).reason;
        if (!is<Returning>(reason)) {
            continue;
        }
        const value = reason.result;
        if (is<Value>(value)) {
            result.replace(value.slot.position, 1);
        }
    }
    for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
        const operation = rows.row(id).operation;
        const other = resultOf(operation);
        if (other !== null) {
            result.replace(other.position, 1);
        }
        if (is<Parts>(operation)) {
            const parts = partSlots(rows, operation);
            for (let part: uint32 = 0; part < parts.count(); part += 1) {
                result.replace(parts.at(part).position, 1);
            }
        }
        if (!is<Write>(operation)) {
            continue;
        }
        const place = rows.place(operation.place);
        const root = place.root;
        if (!is<Id<Slot>>(root)) {
            throw new Error("Expected a write to a slot");
        }
        const next = following(source.code, id);
        const given = next === null ? null : returnedSlot(rows, next);
        if (
            place.steps.count !== 0 ||
            given === null ||
            !given.same(root) ||
            source.holds(root) ||
            passes(source, outline, id)
        ) {
            result.replace(root.position, 1);
        }
    }
    return move(result);
}

function returnedSlot(rows: Body, id: OperationId): SlotId | null {
    const operation = rows.row(id).operation;
    if (!is<Leave>(operation)) {
        return null;
    }
    const exit = operation.exit;
    return is<ReturnExit>(exit) ? exit.value : null;
}
