// Part 24 §5. Keep the same original text through every transfer of a
// position, including a nullable local that is rewritten on a loop back.
import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Circles } from "../../base/order/circles.js";
import { Graph } from "../../base/order/graph.js";
import type { Body } from "../../core/bodies/body.js";
import { filled, Fillers } from "../../core/bodies/fillers.js";
import { Inputs, partSlots } from "../../core/bodies/inputs.js";
import type { Verified } from "../../core/bodies/verified.js";
import { suspends } from "../../core/bodies/walk.js";
import { Widen } from "../../core/operations/build.js";
import { BuiltInTarget, Call } from "../../core/operations/call.js";
import { Test } from "../../core/operations/compute.js";
import type { Operation } from "../../core/operations/operation.js";
import type { Parts } from "../../core/operations/parts.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import { ArmStep, type PlaceId, TargetStep } from "../../core/storage/place.js";
import { InputSlot, isLocal, isTemporary, type Slot, type SlotId } from "../../core/storage/slot.js";
import { is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { builtCode, builtEnd, builtNext, builtPrevious, builtStart } from "../../types/builtins/operations.js";
import { kindAbsence, kindPosition, kindString, kindUnion } from "../../types/domains/domains.js";
import type { Program } from "../rows/program.js";

const excluded: uint32 = 0xffff_ffff;

function holder(program: Program, slot: Slot): boolean {
    if ((!isLocal(slot) && !isTemporary(slot)) || slot.content.mutable()) return false;
    const type = slot.type;
    const kind = program.types.kind(type);
    if (kind.same(kindPosition)) return true;
    if (!kind.same(kindUnion) || program.types.partCount(type) !== 2) return false;
    const a = program.types.kind(program.types.part(type, 0));
    const b = program.types.kind(program.types.part(type, 1));
    return (a.same(kindPosition) && b.same(kindAbsence)) || (b.same(kindPosition) && a.same(kindAbsence));
}

function projected(body: Body, id: PlaceId): boolean {
    const place = body.place(id);
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = body.step(body.at(place.steps, i));
        if (!is<ArmStep | TargetStep>(step)) return false;
    }
    return true;
}

// Identify the input that outlives the walk, including the loan made for
// the call of start or end. A value of a replaceable local is insufficient.
function origin(program: Program, body: Body, fillers: Fillers, receiver: SlotId): uint32 {
    let source = receiver;
    if (!fillers.original(source)) {
        const loan = fillers.lent(source);
        if (loan === null || !loan.access.read() || !projected(body, loan.place)) return excluded;
        const root = body.place(loan.place).root;
        if (!is<Id<Slot>>(root)) return excluded;
        source = root;
    }
    const row = body.slot(source);
    if (!is<InputSlot>(row.role) || !row.content.read() || !fillers.original(source)) return excluded;
    return program.types.kind(row.type).same(kindString) ? source.position + 1 : excluded;
}

function transfers(body: Body, operation: Operation): boolean {
    if (is<Copy>(operation)) return projected(body, operation.place);
    if (is<Move>(operation)) return projected(body, operation.place);
    if (is<Borrow>(operation)) return operation.access.read() && projected(body, operation.place);
    if (is<Write | Widen>(operation)) return true;
    if (!is<Call>(operation)) return false;
    const target = operation.target;
    return is<BuiltInTarget>(target) && (target.operation.same(builtNext) || target.operation.same(builtPrevious));
}

function observes(body: Body, operation: Operation): boolean {
    if (is<Test>(operation)) return operation.shape === null && operation.arms.count === 1 && projected(body, operation.place);
    if (!is<Call>(operation)) return false;
    const target = operation.target;
    return is<BuiltInTarget>(target) && target.operation.same(builtCode);
}

function starts(operation: Operation): boolean {
    if (!is<Call>(operation)) return false;
    const target = operation.target;
    return is<BuiltInTarget>(target) && (target.operation.same(builtStart) || target.operation.same(builtEnd));
}

// Zero means no source yet. A disagreement excludes the entire group.
function agree(answers: mut<Uint32Vector>, slot: uint32, source: uint32): void {
    if (source === 0) return;
    const before = answers.at(slot);
    answers.replace(slot, before === 0 || before === source ? source : excluded);
}

class Walk {
    private links: Graph;
    private sources: Uint32Vector;
    private inputs: Inputs;

    constructor(program: Program, body: Body) {
        const count = body.slotCount();
        this.links = new Graph(count);
        this.sources = zeros(count);
        this.inputs = new Inputs();
        for (let i: uint32 = 0; i < count; i += 1) {
            if (!holder(program, body.slot(new Id<Slot>(i)))) this.sources.replace(i, excluded);
        }
    }

    read(this: mut<Walk>, program: Program, body: Body, fillers: Fillers, operation: Operation): void {
        const output = filled(body, operation);
        this.inputs.read(body.rows, operation);
        if (output !== null && this.inputs.count() === 1) {
            const input = this.inputs.at(0).slot;
            if (starts(operation)) {
                agree(this.sources, output.position, origin(program, body, fillers, input));
                return;
            }
            if (transfers(body, operation)) {
                this.links.connect(input.position, output.position);
                this.links.connect(output.position, input.position);
                return;
            }
        }
        if (output !== null) this.sources.replace(output.position, excluded);
        if (is<Parts>(operation)) {
            const parts = partSlots(body, operation);
            for (let i: uint32 = 0; i < parts.count(); i += 1) this.sources.replace(parts.at(i).position, excluded);
        }
        if (this.inputs.count() === 1 && observes(body, operation)) return;
        for (let i: uint32 = 0; i < this.inputs.count(); i += 1) this.sources.replace(this.inputs.at(i).slot.position, excluded);
    }

    finish(): TextWalks {
        const groups = new Circles(this.links);
        const count = this.sources.count();
        let shared = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const group = groups.of(i);
            if (group !== null) agree(shared, group, this.sources.at(i));
        }
        let origins = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const group = groups.of(i);
            const answer = group === null ? this.sources.at(i) : shared.at(group);
            if (answer !== excluded) origins.replace(i, answer);
        }
        return new TextWalks(move(origins));
    }
}

export class TextWalks {
    private readonly sources: Uint32Vector;

    constructor(sources: owned<Uint32Vector>) { this.sources = move(sources); }

    source(slot: SlotId): SlotId | null {
        const answer = this.sources.at(slot.position);
        return answer === 0 ? null : new Id<Slot>(answer - 1);
    }
}

export function textWalks(program: Program, code: Verified): TextWalks {
    const fillers = new Fillers(code.body);
    let walk = new Walk(program, code.body);
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const row = code.body.row(id).operation;
        if (suspends(row)) return new TextWalks(zeros(code.body.slotCount()));
        walk.read(program, code.body, fillers, row);
    }
    return walk.finish();
}
