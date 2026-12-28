import { Len, ListAction, MachineTarget } from "../../core/operations/machine.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { fits } from "../../base/order/range.js";
import type { Body } from "../../core/bodies/body.js";
import { Fillers, wholeSlot } from "../../core/bodies/fillers.js";
import { type InputSink, type SlotInput, visitInputs } from "../../core/bodies/inputs.js";
import { BuiltInTarget, Call } from "../../core/operations/call.js";
import { below, Bound, Compare, Find } from "../../core/operations/compute.js";
import { Advance, Choose, Element, Entry } from "../../core/operations/control.js";
import { Copy } from "../../core/operations/transfer.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { type Constant, type ConstantId, ScalarConstant } from "../../core/storage/constant.js";
import type { ModuleConstantId } from "../../core/storage/key.js";
import { ArmStep, ElementStep, EntryStep, FieldStep, PayloadStep, SharedStep, type Step, type Operand,
    type Place, type PlaceId, stepType, TargetStep, type Taken } from "../../core/storage/place.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { type borrow, is, type mut, type origins, type uint32 } from "../../platform/core.js";
import { builtFound } from "../../types/builtins/operations.js";
import { hasEntries, kindArray, kindEntry, kindGuard, kindIndex, kindMap, kindShared, kindUInt32, kindUnion, lengthVaries } from "../../types/domains/domains.js";
import { relationLess } from "../../types/domains/operators.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { equalStep } from "../../verify/places/prefixes.js";
import { Outline } from "../rows/outline.js";
import type { Program } from "../rows/program.js";

function matchesIndex(body: Body, step: ElementStep, operand: Operand): boolean {
    const index = step.index;
    if (!is<Id<Slot>>(index)) return is<Id<Constant>>(operand) && index.same(operand);
    if (!is<Id<Place>>(operand)) return false;
    const slot = wholeSlot(body, operand);
    return slot !== null && slot.same(index);
}

function sameCollection(body: Body, counted: Place, place: Place, depth: uint32): boolean {
    const root = place.root;
    const other = counted.root;
    if (is<Id<Slot>>(root) ? !is<Id<Slot>>(other) || !root.same(other) : is<Id<Slot>>(other) || !root.same(other)) return false;
    if (counted.steps.count !== depth) return false;
    for (let i: uint32 = 0; i < depth; i += 1) {
        const a = body.step(body.at(place.steps, i));
        const b = body.step(body.at(counted.steps, i));
        if (!stepType(a).same(stepType(b)) || !equalStep(a, b)) return false;
    }
    return true;
}

function unsignedConstant(program: Program, id: ConstantId): uint32 | null {
    if (id.position >= program.values()) return null;
    const value = program.value(id);
    return is<ScalarConstant>(value) && value.value.kind.same(kindUInt32) ? value.value.bits.word3 : null;
}

// A check must have completed in this block or an enclosing block before
// entry to the operation containing the use. Row numbers alone cannot show this.
class ProjectionChecks implements InputSink {
    private readonly program: borrow<Program, program>;
    private readonly body: borrow<Body, body>;
    private readonly fillers: origins<Fillers, body>;
    private readonly outline: Outline;
    private use: OperationId;
    private valid: boolean;

    constructor(program: Program, body: Body) {
        this.program = program;
        this.body = body;
        this.fillers = new Fillers(body);
        this.outline = new Outline(body);
        this.use = new Id<OperationRow>(0);
        this.valid = true;
    }

    private before(first: OperationId, next: OperationId): boolean {
        const spot = this.outline.spot(first);
        return this.outline.within(spot.block, next) && spot.position < this.outline.inBlock(next, spot.block);
    }

    private counted(id: OperationId, length: PlaceId, place: Place, depth: uint32): boolean {
        const slot = wholeSlot(this.body, length);
        if (slot === null) return false;
        const source = this.fillers.source(slot);
        if (source === null || !this.before(source, id)) return false;
        const op = this.body.row(source).operation;
        if (!is<Call>(op) || op.inputs.count !== 1) return false;
        const target = op.target;
        if (!is<MachineTarget>(target) || !is<ListAction>(target.operation) || !is<Len>(target.operation.action)) return false;
        const receiver = this.body.taken(this.body.at(op.inputs, 0));
        if (!is<Id<Slot>>(receiver)) return false;
        const loan = this.fillers.loan(receiver);
        if (loan === null) return false;
        const base = this.body.place(loan.place);
        return target.type.same(base.type) && sameCollection(this.body, base, place, depth);
    }

    private known(place: Place, depth: uint32, type: TypeId, index: Taken): boolean {
        const program: borrow<Program> = this.program;
        const fixed = program.types.kind(type).same(kindArray);
        if (is<Id<Slot>>(index)) {
            if (index.position >= this.body.slotCount()) return false;
            const domain = this.body.slot(index).type;
            if (fixed && program.types.kind(domain).same(kindIndex)) return program.types.extent(domain).same(program.types.extent(type));
            const op = this.fillers.only(index);
            const root = place.root;
            return is<Advance>(op) && is<Element>(op.item) && is<Id<Slot>>(root) && root.same(op.source)
                && depth === 1 && is<TargetStep>(this.body.step(this.body.at(place.steps, 0)));
        }
        const n = unsignedConstant(program, index);
        if (n === null) return false;
        // A list or slice with a default needs a proof in the arm of each use.
        if (!fixed) return true;
        const limit = program.types.size(program.types.extent(type));
        return limit !== null && n < limit;
    }

    element(place: Place, depth: uint32, type: TypeId, step: ElementStep): boolean {
        const program: borrow<Program> = this.program;
        const kind = program.types.kind(type);
        if (!kind.same(kindArray) && !lengthVaries(kind)) return false;
        if (!program.types.argument(type, 0).same(step.type)) return false;
        const bound = step.bound;
        if (bound === null) return this.known(place, depth, type, step.index);
        const index = step.index;
        if (is<Id<Slot>>(index)) {
            if (index.position >= this.body.slotCount() || !program.types.kind(this.body.slot(index).type).same(kindUInt32)) return false;
        } else if (unsignedConstant(program, index) === null) return false;
        if (bound >= this.body.operationCount()) return false;
        const id = new Id<OperationRow>(bound);
        const op = this.body.row(id).operation;
        if (!is<Bound>(op) || !op.comparison.same(below) || !matchesIndex(this.body, step, op.index)) return false;
        const length = op.length;
        if (lengthVaries(kind)) return is<Id<Place>>(length) && this.counted(id, length, place, depth);
        const size = program.types.size(program.types.extent(type));
        if (size === null || !is<Id<Constant>>(length)) return false;
        const limit = unsignedConstant(program, length);
        return limit !== null && limit === size;
    }

    entry(place: Place, depth: uint32, type: TypeId, step: EntryStep): boolean {
        const kind = this.program.types.kind(type);
        if (!hasEntries(kind) || (!step.key && !kind.same(kindMap))) return false;
        if (!this.program.types.argument(type, step.key ? 0 : 1).same(step.type)) return false;
        if (step.entry.position >= this.body.slotCount() || !this.program.types.kind(this.body.slot(step.entry).type).same(kindEntry)) return false;
        const op = this.fillers.only(step.entry);
        if (is<Find>(op)) return sameCollection(this.body, this.body.place(op.map), place, depth);
        const root = place.root;
        return is<Advance>(op) && is<Entry>(op.item) && is<Id<Slot>>(root) && root.same(op.source)
            && depth === 1 && is<TargetStep>(this.body.step(this.body.at(place.steps, 0)));
    }

    private found(call: Call, entry: SlotId): boolean {
        const target = call.target;
        if (!is<BuiltInTarget>(target) || !target.operation.same(builtFound) || call.inputs.count !== 1) return false;
        const value = this.body.taken(this.body.at(call.inputs, 0));
        if (!is<Id<Slot>>(value)) return false;
        const copy = this.fillers.only(value);
        if (!is<Copy>(copy)) return false;
        const slot = wholeSlot(this.body, copy.place);
        return slot !== null && slot.same(entry);
    }

    // A lookup tests the entry. A defaulted pattern compares the position
    // with the collection count. Only the true arm proves presence.
    private present(place: Place, depth: uint32, index: Taken): boolean {
        let block = this.outline.spot(this.use).block;
        while (block !== 0) {
            const owner = new Id<OperationRow>(this.outline.owner(block) - 1);
            const op = this.body.row(owner).operation;
            const yes = this.outline.inside(owner) === block;
            block = this.outline.spot(owner).block;
            if (!is<Choose>(op) || !yes) continue;
            const test = op.test;
            if (!is<Id<Place>>(test)) continue;
            const slot = wholeSlot(this.body, test);
            if (slot === null) continue;
            const id = this.fillers.source(slot);
            if (id === null || !this.before(id, owner)) continue;
            const check = this.body.row(id).operation;
            if (is<Id<Slot>>(index)) {
                if (is<Call>(check) && this.found(check, index)) return true;
                continue;
            }
            const n = unsignedConstant(this.program, index);
            if (n === null) return false;
            if (!is<Compare>(check) || !check.relation.same(relationLess)) continue;
            const left = check.left;
            const right = check.right;
            if (!is<Id<Constant>>(left) || !is<Id<Place>>(right)) continue;
            const at = unsignedConstant(this.program, left);
            if (at !== null && at === n && this.counted(id, right, place, depth)) return true;
        }
        return false;
    }

    input(this: mut<ProjectionChecks>, _value: SlotInput): void {}
    constant(this: mut<ProjectionChecks>, _id: ConstantId, _take: boolean): void {}
    global(this: mut<ProjectionChecks>, _id: ModuleConstantId): void {}
    path(this: mut<ProjectionChecks>, id: PlaceId): void {
        const place = this.body.place(id);
        const steps = place.steps;
        for (let i: uint32 = 0; i < steps.count; i += 1) {
            const step = this.body.step(this.body.at(steps, i));
            if (is<EntryStep>(step)) {
                const source = this.fillers.source(step.entry);
                if (source === null || !this.before(source, this.use)) { this.valid = false; return; }
                const op = this.body.row(source).operation;
                if (is<Find>(op) && !op.fails && !this.present(place, i, step.entry)) this.valid = false;
            }
            if (!is<ElementStep>(step)) continue;
            const bound = step.bound;
            const index = step.index;
            if (bound !== null) {
                if (!this.before(new Id<OperationRow>(bound), this.use)) this.valid = false;
            } else if (is<Id<Slot>>(index)) {
                const source = this.fillers.source(index);
                if (source !== null && is<Advance>(this.body.row(source).operation) && !this.before(source, this.use)) this.valid = false;
            } else {
                const base = collectionType(this.program, this.body, place, i);
                if (lengthVaries(this.program.types.kind(base)) && !this.present(place, i, index)) this.valid = false;
            }
        }
    }

    ordered(this: mut<ProjectionChecks>, body: Body): boolean {
        for (let i: uint32 = 0; i < body.operationCount(); i += 1) {
            const id = new Id<OperationRow>(i);
            this.use = id;
            visitInputs(this, body.rows, body.row(id).operation);
            if (!this.valid) return false;
        }
        return true;
    }
}

function collectionType(program: Program, body: Body, place: Place, depth: uint32): TypeId {
    if (depth !== 0) return stepType(body.step(body.at(place.steps, depth - 1)));
    const root = place.root;
    return is<Id<Slot>>(root) ? body.slot(root).type : program.constant(root).type;
}

function member(program: Program, type: TypeId, part: TypeId): boolean {
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        if (program.types.member(type, i).same(part)) return true;
    }
    return false;
}

// A narrowing can exclude members. Every listed member must still have
// the same public field with this name at the stated layout position.
function shared(program: Program, body: Body, type: TypeId, step: SharedStep): boolean {
    const count = program.types.memberCount(type);
    if (step.fields.count === 0 || step.fields.count > count || !fits(step.fields.first, step.fields.count, body.rows.pool.count())) return false;
    let members = new PairIndex();
    for (let i: uint32 = 0; i < count; i += 1) members.insert(program.types.member(type, i).position, 0, i + 1);
    for (let i: uint32 = 0; i < step.fields.count; i += 1) {
        const id = body.at(step.fields, i);
        if (id.position >= body.rows.members.count()) return false;
        const item = body.member(id);
        const available = members.lookup(item.member.position, 0);
        if (available === null || available === 0) return false;
        members.replaceAt(available - 1, 0);
        const fields = program.fieldsOf(item.member);
        const position = item.position;
        if (fields === null || position === null || position >= fields.count) return false;
        const field = program.field(program.at(fields, position));
        if (field.restricted || !field.content.owned() || field.name !== step.name || !field.type.same(step.type)) return false;
    }
    return true;
}

// Whether the next step must first follow a stored loan. A missing
// field and a field owned by the wrong type both invalidate the path.
function loanField(program: Program, type: TypeId, step: FieldStep): boolean | null {
    const fields = program.fieldsOf(type);
    if (fields === null || step.position >= fields.count) return null;
    const field = program.field(program.at(fields, step.position));
    if (!step.type.same(field.type)) return null;
    return !field.content.owned();
}

function validPayload(program: Program, type: TypeId, step: ArmStep | PayloadStep | SharedStep, body: Body): boolean {
    if (is<SharedStep>(step)) return shared(program, body, type, step);
    const kind = program.types.kind(type);
    if (is<ArmStep>(step)) return kind.same(kindUnion) && member(program, type, step.type);
    return (kind.same(kindShared) || kind.same(kindGuard)) && program.types.argument(type, 0).same(step.type);
}

// Check each step against the type before it. A place may stop at a
// loan cell itself, for example when installing its initial value.
export function validPlaces(program: Program, body: Body): boolean {
    let checks: ProjectionChecks | null = null;
    for (let i: uint32 = 0; i < body.rows.places.count(); i += 1) {
        const place = body.place(new Id<Place>(i));
        const root = place.root;
        if (is<Id<Slot>>(root) ? root.position >= body.slotCount() : root.position >= program.constants()) return false;
        let type = collectionType(program, body, place, 0);
        if (type.position >= program.types.count()) return false;
        let loan = is<Id<Slot>>(root) && !body.slot(root).content.owned();
        const steps = place.steps;
        if (!fits(steps.first, steps.count, body.rows.pool.count())) return false;
        for (let j: uint32 = 0; j < steps.count; j += 1) {
            const id = body.at(steps, j);
            if (id.position >= body.rows.steps.count()) return false;
            const step: Step = body.step(id);
            if (stepType(step).position >= program.types.count()) return false;
            if (loan !== is<TargetStep>(step)) return false;
            loan = false;
            if (is<FieldStep>(step)) {
                const next = loanField(program, type, step);
                if (next === null) return false;
                loan = next;
            } else if (is<TargetStep>(step)) {
                if (!step.type.same(type)) return false;
            } else if (is<ElementStep>(step)) {
                if (checks === null) checks = new ProjectionChecks(program, body);
                if (!checks.element(place, j, type, step)) return false;
            } else if (is<EntryStep>(step)) {
                if (checks === null) checks = new ProjectionChecks(program, body);
                if (!checks.entry(place, j, type, step)) return false;
            } else if (!validPayload(program, type, step, body)) return false;
            type = stepType(step);
        }
        if (!type.same(place.type)) return false;
    }
    return checks === null || checks.ordered(body);
}
