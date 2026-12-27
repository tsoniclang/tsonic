import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { late, nesting, Site, type Nesting } from "@program/reads/nesting";
import type { OperationId, Operation } from "@core/operations/operation";
import { Arithmetic, Compare, Unary, Not, Convert } from "@core/operations/compute";
import { Advance, Choose, Produce } from "@core/operations/control";
import { Write } from "@core/operations/transfer";
import { Call } from "@core/operations/call";
import { Id } from "@base/identity/id";
import type { Program } from "@program/rows/program";
import { usePut, type Verified } from "@core/bodies/verified";
import type { CallSignature } from "@core/storage/signature";
import { InputSlot, type Slot } from "@core/storage/slot";
import { FieldStep, TargetStep, type PlaceId } from "@core/storage/place";
import { lendsInput } from "../../layout/loan.js";
import type { Fillers } from "@core/bodies/fillers";
import { is, move, type borrow, type mut, type uint32 } from "@platform/core";

// A grant is per operand. The Rust tree records its inverse only for a
// single-use result whose storage is a scalar expression. Other values
// keep their names, in particular a pending result or a checked failure.
function scalar(operation: Operation): boolean {
    return is<Arithmetic | Unary | Convert | Not | Compare>(operation);
}

function inputs(code: Verified, answers: Nesting, producers: mut<Uint32Vector>): Uint32Vector {
    let sites = zeros(code.body.operationCount());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const operation = code.body.row(id).operation;
        if (is<Advance>(operation) && is<Produce>(operation.item)) producers.replace(operation.source.position, 1);
        let suffix = scalar(operation) || is<Choose | Write | Call>(operation);
        const reads = code.uses(id);
        for (let j = reads.count; j > 0; j -= 1) {
            const read = code.use(code.at(reads, j - 1));
            const at = answers.at(new Site(id, read.order));
            if (read.action.same(usePut) || !suffix || at === null || !at.here) continue;
            const producer = at.producer;
            if (!scalar(code.body.row(producer).operation) || code.fails(producer)) {
                suffix = false;
                continue;
            }
            sites.replace(producer.position, id.position + 1);
        }
    }
    return move(sites);
}

export class Uses {
    private readonly fillers: borrow<Fillers, fillers>;

    private readonly placement: Nesting;
    private readonly consumers: Uint32Vector;
    private readonly producers: Uint32Vector;

    constructor(fillers: Fillers, code: Verified) {
        this.fillers = fillers;
        const placement = nesting(code, late);
        let producers = zeros(code.body.slotCount());
        this.consumers = inputs(code, placement, producers);
        this.producers = move(producers);
        this.placement = move(placement);
    }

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

    loan(position: uint32): PlaceId | null {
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
