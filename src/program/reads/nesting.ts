import { PairIndex } from "../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Fillers } from "../../core/bodies/fillers.js";
import { type Verified, useChange, useLend, usePut, type Use } from "../../core/bodies/verified.js";
import { BlockWalk, suspends } from "../../core/bodies/walk.js";
import { Begin } from "../../core/operations/build.js";
import { Advance, Leave, ReturnExit } from "../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { Pin, Write } from "../../core/operations/transfer.js";
import type { Block } from "../../core/storage/block.js";
import type { PlaceId } from "../../core/storage/place.js";
import { Pool } from "../../core/storage/pool.js";
import type { Run } from "../../core/storage/run.js";
import { isTemporary, resultSlot, SlotUse } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { type List, appendRow, createList, rowAt, rowCount } from "../../platform/list.js";
import { SlotAccess, whole } from "./slot-access.js";

class Reads implements ImplicitlyCopyable {
    readonly delayed: boolean;
    constructor(delayed: boolean) { this.delayed = delayed; }
}
export type { Reads };
export const ordered = new Reads(false);
export const late = new Reads(true);

export class Site implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly order: uint32;
    constructor(operation: OperationId, order: uint32) {
        this.operation = operation;
        this.order = order;
    }
}

export class Original implements ImplicitlyCopyable {
    readonly copy: OperationId;
    readonly place: PlaceId;
    readonly via: Run<OperationRow>;
    constructor(copy: OperationId, place: PlaceId, via: Run<OperationRow>) {
        this.copy = copy;
        this.place = place;
        this.via = via;
    }
}

export class At implements ImplicitlyCopyable {
    readonly producer: OperationId;
    readonly here: boolean;
    readonly original: Original | null;
    constructor(producer: OperationId, here: boolean, original: Original | null) {
        this.producer = producer;
        this.here = here;
        this.original = original;
    }
}

// A result slot is eligible at the returning handoff itself. It never
// licenses eliminating the Leave, the waiting payload or its later loss.
function candidate(code: Verified, access: SlotAccess, makers: Fillers, id: OperationId, use: Use): OperationId | null {
    if (use.action.same(useChange) || use.action.same(useLend)) return null;
    const slot = whole(code.body, use.subject);
    if (slot === null || !access.sole(slot)) return null;
    const value = code.body.slot(slot);
    if (!isTemporary(value)) {
        const role = value.role;
        const op = code.body.row(id).operation;
        if (!is<SlotUse>(role) || !role.same(resultSlot) || !is<Leave>(op) || !is<ReturnExit>(op.exit)) return null;
    }
    const source = makers.source(slot);
    if (source === null) return null;
    const op = code.body.row(source).operation;
    if (is<Begin | Advance | Pin>(op) || suspends(op)) return null;
    if (is<Write>(op) && access.writes.at(slot) !== 1) return null;
    return source;
}

export class Nesting {
    private readonly access: SlotAccess;
    private index: PairIndex;
    private answers: List<At>;
    private pool: Pool;
    private first: Uint32Vector;

    constructor(code: Verified, reads: Reads) {
        this.access = new SlotAccess(code);
        this.index = new PairIndex();
        this.answers = createList<At>();
        this.pool = new Pool();
        this.first = zeros(code.body.rows.operations.count());
        const makers = new Fillers(code.body);
        let walk = new BlockWalk(code.body);
        while (walk.more()) {
            const visit = walk.next(code.body);
            this.block(code, reads, makers, visit.block);
        }
    }

    private block(this: mut<Nesting>, code: Verified, reads: Reads, makers: Fillers, block: Block): void {
        for (let i: uint32 = 0; i < block.count; i += 1) {
            const id = code.body.operation(block, i);
            const uses = code.uses(id);
            let first = i;
            for (let j = uses.count; j !== 0; j -= 1) {
                const use = code.use(code.at(uses, j - 1));
                if (use.action.same(usePut)) continue;
                const source = candidate(code, this.access, makers, id, use);
                if (source === null || first === 0 || !code.body.operation(block, first - 1).same(source)) break;
                if (reads.delayed && first !== i) break;
                this.index.insert(id.position, use.order, rowCount(this.answers));
                appendRow(this.answers, new At(source, true, null));
                first = this.first.at(source.position);
            }
            this.first.replace(id.position, first);
        }
    }

    at(site: Site): At | null {
        const found = this.index.lookup(site.operation.position, site.order);
        return found === null ? null : rowAt(this.answers, found);
    }

    via(run: Run<OperationRow>, index: uint32): OperationId { return this.pool.at(run, index); }
    spares(id: OperationId): boolean { return this.access.spares(id); }
}

export function nesting(code: Verified, reads: Reads): Nesting { return new Nesting(code, reads); }
