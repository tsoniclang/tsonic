import { Id } from "../../src/base/id.js";
import { IdList } from "../../src/base/id-list.js";
import { BodyRows } from "../../src/core/body.js";
import { Capture } from "../../src/core/build.js";
import type { Constant } from "../../src/core/constant.js";
import type { ModuleConstantKey } from "../../src/core/key.js";
import { ScopeMark } from "../../src/core/marks.js";
import { OperationRow } from "../../src/core/operation.js";
import { ArmStep, ElementStep, FieldStep, type Operand, Place, type Step, type Taken, TargetStep } from "../../src/core/place.js";
import { CaptureSlot, InputSlot, localSlot, resultSlot, Slot, type SlotRole, temporarySlot } from "../../src/core/slot.js";
import { FlagChange, type ReleaseStep, ScopeExit } from "../../src/core/release.js";
import type { Run } from "../../src/core/run.js";
import { Facts } from "../../src/core/verified.js";
import { Uint32Vector } from "../../src/base/uint32-vector.js";
import { createList, type List } from "../../src/platform/list.js";
import type { TypeRow } from "../../src/types/type-rows.js";
import type { mut, uint32 } from "../../src/platform/core.js";
import { passing, slotAt, typeAt } from "./builder.tsonic.js";

// The body of one function while it is written.
export class Draft {
    // The origin of the first operation. The next ones follow.
    first: uint32;
    // 0 for an ordinary function, 1 for a task, 2 for a sequence.
    form: uint32;
    code: BodyRows;
    // The scopes that are open now, from outside to inside.
    scopes: IdList<ScopeMark>;
    steps: IdList<Step>;
    taken: IdList<Taken>;
    captured: IdList<Capture>;
    inputSlots: IdList<Slot>;
    captureSlots: IdList<Slot>;
    operations: IdList<OperationRow>;
    // Blocks that are written now, by the number of operations before each, and those that are complete.
    starts: Uint32Vector;
    firsts: Uint32Vector;
    counts: Uint32Vector;
    operands: List<Operand>;
    // What verify would have found out, for a body that it does not know yet.
    facts: Facts;
    byHand: boolean;
    released: IdList<ReleaseStep>;
    runs: List<Run<ReleaseStep>>;
    exits: IdList<ScopeExit>;
    changes: IdList<FlagChange>;
    arms: IdList<TypeRow>;
    set: Run<FlagChange> | null;
    // For each operation one more than the run of its previous value, and whether it completes.
    previous: Uint32Vector;
    completes: Uint32Vector;

    constructor(first: uint32) {
        this.first = first;
        this.facts = new Facts();
        this.byHand = false;
        this.released = new IdList<ReleaseStep>();
        this.runs = createList<Run<ReleaseStep>>();
        this.exits = new IdList<ScopeExit>();
        this.changes = new IdList<FlagChange>();
        this.arms = new IdList<TypeRow>();
        this.set = null;
        this.previous = new Uint32Vector(0xffff_ffff);
        this.completes = new Uint32Vector(0xffff_ffff);
        this.starts = new Uint32Vector(0xffff_ffff);
        this.firsts = new Uint32Vector(0xffff_ffff);
        this.counts = new Uint32Vector(0xffff_ffff);
        this.operands = createList<Operand>();
        this.form = 0;
        this.code = new BodyRows();
        this.scopes = new IdList<ScopeMark>();
        this.scopes.append(this.code.scopes.add(new ScopeMark()));
        this.steps = new IdList<Step>();
        this.taken = new IdList<Taken>();
        this.captured = new IdList<Capture>();
        this.inputSlots = new IdList<Slot>();
        this.captureSlots = new IdList<Slot>();
        this.operations = new IdList<OperationRow>();
    }
}

export function createDraft(first: uint32): Draft { return new Draft(first); }

// Slots and places.
export function addSlot(draft: mut<Draft>, role: SlotRole, type: uint32, mode: uint32): Id<Slot> {
    const scope = draft.scopes.at(draft.scopes.count() - 1);
    return draft.code.slots.add(new Slot(role, typeAt(type), passing(mode), null, scope));
}

export function input(draft: mut<Draft>, type: uint32, mode: uint32): uint32 {
    const role = new InputSlot(draft.inputSlots.count());
    const slot = addSlot(draft, role, type, mode);
    draft.inputSlots.append(slot);
    return slot.position;
}

export function captureSlot(draft: mut<Draft>, type: uint32, mode: uint32): uint32 {
    const role = new CaptureSlot(draft.captureSlots.count());
    const slot = addSlot(draft, role, type, mode);
    draft.captureSlots.append(slot);
    return slot.position;
}

export function local(draft: mut<Draft>, type: uint32, mode: uint32): uint32 { return addSlot(draft, localSlot, type, mode).position; }
export function temporary(draft: mut<Draft>, type: uint32, mode: uint32): uint32 {
    return addSlot(draft, temporarySlot, type, mode).position;
}
export function output(draft: mut<Draft>, type: uint32, mode: uint32): uint32 { return addSlot(draft, resultSlot, type, mode).position; }

export function fieldStep(draft: mut<Draft>, position: uint32, type: uint32): void {
    draft.steps.append(draft.code.steps.add(new FieldStep(position, typeAt(type))));
}
export function elementStep(draft: mut<Draft>, index: uint32, type: uint32): void {
    draft.steps.append(draft.code.steps.add(new ElementStep(slotAt(index), typeAt(type))));
}
export function constantStep(draft: mut<Draft>, index: uint32, type: uint32): void {
    draft.steps.append(draft.code.steps.add(new ElementStep(new Id<Constant>(index), typeAt(type))));
}
export function armStep(draft: mut<Draft>, type: uint32): void { draft.steps.append(draft.code.steps.add(new ArmStep(typeAt(type)))); }
export function targetStep(draft: mut<Draft>, type: uint32): void {
    draft.steps.append(draft.code.steps.add(new TargetStep(typeAt(type))));
}

export function place(draft: mut<Draft>, root: uint32, type: uint32): uint32 {
    const steps = draft.code.pool.run(draft.steps);
    draft.steps.clear();
    return draft.code.places.add(new Place(slotAt(root), steps, typeAt(type))).position;
}

// A place in a constant of a module.
export function constantPlace(draft: mut<Draft>, constant: uint32, type: uint32): uint32 {
    const steps = draft.code.pool.run(draft.steps);
    draft.steps.clear();
    return draft.code.places.add(new Place(new Id<ModuleConstantKey>(constant), steps, typeAt(type))).position;
}
