import { BodyStamps } from "../../../src/core/bodies/structure.js";
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { BodyRows } from "../../../src/core/bodies/body.js";
import { Capture } from "../../../src/core/operations/build.js";
import type { Constant } from "../../../src/core/storage/constant.js";
import type { ModuleConstantKey } from "../../../src/core/storage/key.js";
import { ScopeMark } from "../../../src/core/storage/marks.js";
import { OperationRow } from "../../../src/core/operations/operation.js";
import type { NamedElement } from "../../../src/core/operations/parts.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    MemberField,
    type Operand,
    Place,
    SharedStep,
    type Step,
    type Taken,
    TargetStep,
} from "../../../src/core/storage/place.js";
import {
    CaptureSlot,
    InputSlot,
    localSlot,
    resultSlot,
    Slot,
    type SlotRole,
    temporarySlot,
} from "../../../src/core/storage/slot.js";
import type { Release } from "../../../src/core/bodies/release.js";
import type { Run, DirectRows } from "../../../src/core/storage/run.js";
import { Uint32Vector } from "../../../src/base/identity/uint32-vector.js";
import { createList, type List } from "../../../src/platform/list.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../../src/platform/core.js";
import { type Builder, passing, slotAt, typeAt } from "./builder.tsonic.js";

// Tests prescribe effects in execution order, independent of analysis.
export class Branch implements ImplicitlyCopyable {
    readonly flag: uint32;
    readonly yes: uint32;
    readonly no: uint32;
    constructor(flag: uint32, yes: uint32, no: uint32) {
        this.flag = flag;
        this.yes = yes;
        this.no = no;
    }
}
export type Piece = Release | Branch;

export class Ending implements ImplicitlyCopyable {
    readonly mark: uint32;
    readonly operation: uint32;
    readonly event: string;
    readonly group: uint32;
    constructor(mark: uint32, operation: uint32, event: string, group: uint32) {
        this.mark = mark;
        this.operation = operation;
        this.event = event;
        this.group = group;
    }
}

export class Change implements ImplicitlyCopyable {
    readonly operation: uint32;
    readonly event: string;
    readonly unless: uint32;
    readonly value: boolean;
    constructor(operation: uint32, event: string, unless: uint32, value: boolean) {
        this.operation = operation;
        this.event = event;
        this.unless = unless;
        this.value = value;
    }
}

export class Bit implements ImplicitlyCopyable {
    readonly scope: uint32;
    readonly start: boolean;
    readonly changes: Run<Change, DirectRows>;
    constructor(scope: uint32, start: boolean, changes: Run<Change, DirectRows>) {
        this.scope = scope;
        this.start = start;
        this.changes = changes;
    }
}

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
    members: IdList<MemberField>;
    parts: IdList<Slot>;
    named: IdList<NamedElement>;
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
    pieces: List<Piece>;
    batches: List<Run<Piece, DirectRows>>;
    exits: List<Ending>;
    changes: List<Change>;
    bits: List<Bit>;
    byHand: boolean;
    arms: IdList<TypeRow>;
    // For each operation the list of its previous value, and whether it completes.
    previous: Uint32Vector;
    completes: Uint32Vector;

    constructor(first: uint32, stamps: mut<BodyStamps>) {
        this.first = first;
        this.pieces = createList<Piece>();
        this.batches = createList<Run<Piece, DirectRows>>();
        this.changes = createList<Change>();
        this.bits = createList<Bit>();
        this.byHand = false;
        this.exits = createList<Ending>();
        this.arms = new IdList<TypeRow>();
        this.previous = new Uint32Vector(0xffff_ffff);
        this.completes = new Uint32Vector(0xffff_ffff);
        this.starts = new Uint32Vector(0xffff_ffff);
        this.firsts = new Uint32Vector(0xffff_ffff);
        this.counts = new Uint32Vector(0xffff_ffff);
        this.operands = createList<Operand>();
        this.form = 0;
        this.code = new BodyRows(stamps.next());
        this.scopes = new IdList<ScopeMark>();
        this.scopes.append(this.code.scopes.add(new ScopeMark()));
        this.steps = new IdList<Step>();
        this.members = new IdList<MemberField>();
        this.parts = new IdList<Slot>();
        this.named = new IdList<NamedElement>();
        this.taken = new IdList<Taken>();
        this.captured = new IdList<Capture>();
        this.inputSlots = new IdList<Slot>();
        this.captureSlots = new IdList<Slot>();
        this.operations = new IdList<OperationRow>();
    }
}

export function createDraft(builder: mut<Builder>, first: uint32): Draft {
    return new Draft(first, builder.stamps);
}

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

export function local(draft: mut<Draft>, type: uint32, mode: uint32): uint32 {
    return addSlot(draft, localSlot, type, mode).position;
}
export function temporary(draft: mut<Draft>, type: uint32, mode: uint32): uint32 {
    return addSlot(draft, temporarySlot, type, mode).position;
}
export function output(draft: mut<Draft>, type: uint32, mode: uint32): uint32 {
    return addSlot(draft, resultSlot, type, mode).position;
}

export function fieldStep(draft: mut<Draft>, position: uint32, type: uint32): void {
    draft.steps.append(draft.code.steps.add(new FieldStep(position, typeAt(type))));
}
export function elementStep(draft: mut<Draft>, index: uint32, type: uint32): void {
    draft.steps.append(draft.code.steps.add(new ElementStep(slotAt(index), typeAt(type), null)));
}
export function constantStep(draft: mut<Draft>, index: uint32, type: uint32): void {
    draft.steps.append(draft.code.steps.add(new ElementStep(new Id<Constant>(index), typeAt(type), null)));
}
export function armStep(draft: mut<Draft>, type: uint32): void {
    draft.steps.append(draft.code.steps.add(new ArmStep(typeAt(type))));
}
// The members come first. `position` is one more than the position of the field, or zero if it is not known.
export function memberField(draft: mut<Draft>, type: uint32, position: uint32): void {
    draft.members.append(draft.code.members.add(new MemberField(typeAt(type), position === 0 ? null : position - 1)));
}
export function sharedStep(draft: mut<Draft>, name: string, type: uint32): void {
    const run = draft.code.pool.run(draft.members);
    draft.members.clear();
    draft.steps.append(draft.code.steps.add(new SharedStep(name, typeAt(type), run)));
}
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
