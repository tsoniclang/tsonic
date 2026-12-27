import { uniform } from "../../layout/rounds.js";
import { directSequence, pinTask, readyTask, pinSequence, pinAsyncSequence } from "../../tree/statement.js";
import { Stays } from "@program/targets/control/stays";
import type { InstanceKey } from "@core/storage/key";
import type { Layout } from "../../layout/layout.js";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { late, nesting, Site, type Original, type Nesting } from "@program/reads/nesting";
import type { OperationId, Operation } from "@core/operations/operation";
import { Arithmetic, Compare, Unary, Not, Convert } from "@core/operations/compute";
import { Advance, Choose, Produce } from "@core/operations/control";
import { Widen } from "@core/operations/build";
import type { Releasing } from "@program/targets/releasing";
import { Borrow, Copy, Write } from "@core/operations/transfer";
import { BuiltInTarget, Call } from "@core/operations/call";
import { Id } from "@base/identity/id";
import type { Program } from "@program/rows/program";
import { usePut, type Verified } from "@core/bodies/verified";
import type { CallSignature } from "@core/storage/signature";
import { InputSlot, type Slot } from "@core/storage/slot";
import { FieldStep, TargetStep, type Place, type PlaceId } from "@core/storage/place";
import { lendsInput } from "../../layout/loan.js";
import type { Fillers } from "@core/bodies/fillers";
import { is, move, type borrow, type origins, type mut, type uint32 } from "@platform/core";

// A grant is per operand. The Rust tree records its inverse only for a
// single-use result whose storage is a scalar expression. Other values
// keep their names, in particular a pending result or a checked failure.
function scalar(operation: Operation): boolean {
    return is<Arithmetic | Unary | Convert | Not | Compare>(operation);
}

// For a granted call input keep the original address in read slots all
// the way through its conversions. Materialize any physical end instead.
function lend(code: Verified, answers: Nesting, ends: Releasing, source: Original, slots: mut<Uint32Vector>): void {
    const copy = code.body.row(source.copy).operation;
    if (!is<Copy>(copy) || ends.has(code.body.slot(copy.result).type)) return;
    for (let i: uint32 = 0; i < source.via.count; i += 1) {
        const op = code.body.row(answers.via(source.via, i)).operation;
        if (is<Widen>(op) && ends.has(op.to)) return;
    }
    const origin = source.place.position + 1;
    slots.replace(copy.result.position, origin);
    for (let i: uint32 = 0; i < source.via.count; i += 1) {
        const op = code.body.row(answers.via(source.via, i)).operation;
        if (is<Widen>(op)) slots.replace(op.result.position, origin);
        if (is<Borrow>(op)) slots.replace(op.result.position, origin);
    }
}

function inputs(code: Verified, answers: Nesting, ends: Releasing, producers: mut<Uint32Vector>, loans: mut<Uint32Vector>): Uint32Vector {
    let sites = zeros(code.body.operationCount());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const operation = code.body.row(id).operation;
        if (is<Advance>(operation) && is<Produce>(operation.item)) producers.replace(operation.source.position, 1);
        let suffix = scalar(operation) || is<Choose | Write | Call>(operation);
        const reads = code.uses(id);
        for (let j = reads.count; j > 0; j -= 1) {
            const read = code.use(code.at(reads, j - 1));
            const at = answers.at(new Site(id, read.order));
            if (is<Call>(operation) && at !== null) {
                const original = at.original;
                if (original !== null) lend(code, answers, ends, original, loans);
            }
            if (read.action.same(usePut) || !suffix || at === null || !at.here) continue;
            const producer = at.producer;
            const made = code.body.row(producer).operation;
            const address = is<Call>(operation) && !is<BuiltInTarget>(operation.target) && is<Borrow>(made);
            if ((!address && !scalar(made)) || code.fails(producer)) {
                suffix = false;
                continue;
            }
            sites.replace(producer.position, id.position + 1);
        }
    }
    return move(sites);
}

// A tagged holder has a fixed Rust payload type. Only a whole chain of
// ordinary handles can infer the local future type of a contained maker.
function framesAt(program: Program, layout: Layout, body: uint32, code: Verified, stays: Stays): Uint32Vector {
    const waiting = layout.selection.bodies.form(program, body).waits;
    let slots = zeros(code.body.slotCount());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        if (!layout.frames.inside(body, id)) continue;
        const call = code.body.row(id).operation;
        if (!is<Call>(call)) continue;
        const target = call.target;
        if (!is<Id<InstanceKey>>(target)) continue;
        const result = call.result;
        const form = program.instance(target).form;
        if (result === null || (!form.yields && !waiting)) continue;
        const holders = stays.holders(result);
        if (!uniform(code, result, holders)) continue;
        const ready = !form.yields && layout.pending.at(layout.selection.bodies.instance(target)) === 0;
        const producer = layout.rounds.source(body, id) !== 0 ? directSequence : form.waits ? pinAsyncSequence : pinSequence;
        for (let i: uint32 = 0; i < holders.count(); i += 1) slots.replace(holders.at(i).position, ready ? readyTask : 1);
        slots.replace(result.position, form.yields ? producer : ready ? readyTask : pinTask);
    }
    return move(slots);
}

export class Uses {
    readonly body: uint32;
    readonly stays: origins<Stays, code>;
    private readonly framesAt: Uint32Vector;
    private readonly fillers: borrow<Fillers, fillers>;

    private readonly placement: Nesting;
    private readonly consumers: Uint32Vector;
    private readonly producers: Uint32Vector;

    private readonly loans: Uint32Vector;

    constructor(fillers: Fillers, code: Verified, program: Program, layout: Layout, body: uint32) {
        this.body = body;
        const stays = new Stays(code);
        this.framesAt = framesAt(program, layout, body, code, stays);
        this.stays = move(stays);
        this.fillers = fillers;
        const placement = nesting(code, late);
        let producers = zeros(code.body.slotCount());
        let loans = zeros(code.body.slotCount());
        this.consumers = inputs(code, placement, layout.releasing, producers, loans);
        this.loans = move(loans);
        this.producers = move(producers);
        this.placement = move(placement);
    }

    localFrame(position: uint32): uint32 { return this.framesAt.count() === 0 ? 0 : this.framesAt.at(position); }

    producer(slot: Id<Slot>): boolean { return this.producers.at(slot.position) !== 0; }

    spares(id: OperationId): boolean { return this.placement.spares(id); }

    // Count towards the outer use. Every chain is split before the printer
    // reaches its expression depth budget. No operation order is inferred.
    nested(id: OperationId): boolean {
        let next = this.consumers.at(id.position);
        if (next === 0) return false;
        for (let depth: uint32 = 1; depth < 100; depth += 1) {
            next = this.consumers.at(next - 1);
            if (next === 0) return true;
        }
        return false;
    }

    original(position: uint32): boolean { return this.loans.at(position) !== 0; }

    private loan(position: uint32): PlaceId | null {
        const origin = this.loans.at(position);
        if (origin !== 0) return new Id<Place>(origin - 1);
        const slot = new Id<Slot>(position);
        const loan = this.fillers.loan(slot);
        if (loan === null) return null;
        return loan.place;
    }

    // A shared input reference outlives the whole body. Only plain fields
    // preserve this origin without going through another address.
    reference(program: Program, code: Verified, signature: CallSignature, position: uint32): boolean {
        const id = this.loan(position);
        if (id === null) return false;
        const path = code.body.place(id);
        const root = path.root;
        if (!is<Id<Slot>>(root) || path.steps.count === 0) return false;
        const input = code.body.slot(root);
        const role = input.role;
        if (!is<InputSlot>(role) || !input.content.read() || !this.fillers.original(root) || lendsInput(program, signature, role.position)) return false;
        for (let i: uint32 = 0; i < path.steps.count; i += 1) {
            const step = code.body.step(code.body.at(path.steps, i));
            if (i === 0 ? !is<TargetStep>(step) : !is<FieldStep>(step)) return false;
        }
        return true;
    }
}
