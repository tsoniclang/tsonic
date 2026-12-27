import { Id } from "../../base/identity/id.js";
import type { Body } from "../../core/bodies/body.js";
import { Fillers, wholeSlot } from "../../core/bodies/fillers.js";
import { type InputSink, type SlotInput, visitInputs } from "../../core/bodies/inputs.js";
import { BuiltInTarget, Call } from "../../core/operations/call.js";
import { below, Bound, Compare } from "../../core/operations/compute.js";
import { Advance, Choose, Element } from "../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { type Constant, type ConstantId, ScalarConstant } from "../../core/storage/constant.js";
import type { ModuleConstantId } from "../../core/storage/key.js";
import { ElementStep, type Operand, type Place, type PlaceId, stepType, TargetStep, type Taken } from "../../core/storage/place.js";
import type { Slot } from "../../core/storage/slot.js";
import { type borrow, is, type mut, type origins, type uint32 } from "../../platform/core.js";
import { builtCount } from "../../types/builtins/operations.js";
import { kindArray, kindIndex, kindUInt32, lengthVaries } from "../../types/domains/domains.js";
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
    return is<ScalarConstant>(value) && value.value.kind.same(kindUInt32) ? value.value.bits.low : null;
}

// A check must have completed in this block or an enclosing block before
// entry to the operation containing the use. Row numbers alone cannot show this.
class ElementChecks implements InputSink {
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
        if (!is<BuiltInTarget>(target) || !target.operation.same(builtCount)) return false;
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

    // The test and the element in a defaulted pattern can use distinct
    // constant rows for the same position. Only the true arm proves it.
    private present(place: Place, depth: uint32, index: ConstantId): boolean {
        const n = unsignedConstant(this.program, index);
        if (n === null) return false;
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
            if (!is<Compare>(check) || !check.relation.same(relationLess)) continue;
            const left = check.left;
            const right = check.right;
            if (!is<Id<Constant>>(left) || !is<Id<Place>>(right)) continue;
            const at = unsignedConstant(this.program, left);
            if (at !== null && at === n && this.counted(id, right, place, depth)) return true;
        }
        return false;
    }

    input(this: mut<ElementChecks>, _value: SlotInput): void {}
    constant(this: mut<ElementChecks>, _id: ConstantId, _take: boolean): void {}
    global(this: mut<ElementChecks>, _id: ModuleConstantId): void {}
    path(this: mut<ElementChecks>, id: PlaceId): void {
        const place = this.body.place(id);
        const steps = place.steps;
        for (let i: uint32 = 0; i < steps.count; i += 1) {
            const step = this.body.step(this.body.at(steps, i));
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

    ordered(this: mut<ElementChecks>, body: Body): boolean {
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

// Every stored place, including an unused one, names an existing root.
export function validPlaces(program: Program, body: Body): boolean {
    let checks: ElementChecks | null = null;
    for (let i: uint32 = 0; i < body.rows.places.count(); i += 1) {
        const place = body.place(new Id<Place>(i));
        let type = collectionType(program, body, place, 0);
        const steps = place.steps;
        for (let j: uint32 = 0; j < steps.count; j += 1) {
            const step = body.step(body.at(steps, j));
            if (is<ElementStep>(step)) {
                if (checks === null) checks = new ElementChecks(program, body);
                if (!checks.element(place, j, type, step)) return false;
            }
            type = stepType(step);
        }
        if (!type.same(place.type)) return false;
    }
    return checks === null || checks.ordered(body);
}
