import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Widen } from "../../core/operations/build.js";
import type { Body } from "../../core/bodies/body.js";
import { Call } from "../../core/operations/call.js";
import { type Fillers, wholeSlot } from "../../core/bodies/fillers.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Copy } from "../../core/operations/transfer.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import type { Ledger } from "./access.js";
import { Access, Entry, type Reach } from "../state/entries.js";
import { type Lending, noSupport } from "../state/supports.js";

// The slot of the copy that a call gets a loan of, also as an arm of a union. Null if the input is something else.
function given(body: Body, fillers: Fillers, input: SlotId): SlotId | null {
    const loan = fillers.loan(input);
    let slot = loan === null ? null : wholeSlot(body.rows, loan.place);
    while (slot !== null) {
        const operation = body.rows.slots.at(slot).name === null ? fillers.only(slot) : null;
        if (is<Copy>(operation)) return operation.written ? null : slot;
        const value = is<Widen>(operation) ? operation.value : null;
        slot = is<Id<Slot>>(value) ? value : null;
    }
    return null;
}

// The copies that calls get for their inputs. The slot of such a copy is watched as if it held a loan of the place. If nothing
// has broken this loan when the call is over, the call could have had the place itself.
export class Spares {
    // For each slot that is watched one more than the call, or zero.
    private calls: Uint32Vector;
    private slots: IdList<Slot>;
    // One for each slot whose copy is needed.
    private needed: Uint32Vector;

    constructor(ledger: Ledger, fillers: Fillers) {
        const body: borrow<Body> = ledger.body;
        const count = body.rows.slots.count();
        this.calls = zeros(count);
        this.needed = zeros(count);
        this.slots = new IdList<Slot>();
        for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) {
            const operation = body.rows.operations.at(new Id<OperationRow>(row)).operation;
            if (!is<Call>(operation)) continue;
            for (let position: uint32 = 0; position < operation.inputs.count; position += 1) {
                const input = body.rows.taken.at(body.rows.pool.at(operation.inputs, position));
                const slot = is<Id<Slot>>(input) ? given(body, fillers, input) : null;
                // The slot of a value with loans says what these depend on.
                if (slot === null || !ledger.storage.bare(slot)) continue;
                this.calls.replace(slot.position, row + 1);
                this.slots.append(slot);
            }
        }
    }

    watches(slot: SlotId): boolean { return this.calls.at(slot.position) !== 0; }

    // The copy has just been made from these places.
    begin(this: mut<Spares>, ledger: mut<Ledger>, held: mut<Lending>, slot: SlotId, reach: Reach): void {
        let support = noSupport();
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            support = ledger.supports.withEntry(support, new Entry(end.region, new Access(false, false, false), end.way));
        }
        const cell = ledger.storage.slot(slot);
        ledger.store(held, cell, support);
    }

    // The operation has done everything that it does with places.
    end(this: mut<Spares>, ledger: mut<Ledger>, held: mut<Lending>, operation: OperationId): void {
        for (let position: uint32 = 0; position < this.slots.count(); position += 1) {
            const slot = this.slots.at(position);
            if (this.calls.at(slot.position) !== operation.position + 1) continue;
            const cell = ledger.storage.slot(slot);
            const support = held.get(cell);
            if (support !== null && ledger.supports.at(support).broken()) this.needed.replace(slot.position, 1);
            ledger.store(held, cell, noSupport());
        }
    }

    // While the body waits, others can change every place.
    suspend(this: mut<Spares>, ledger: mut<Ledger>, held: Lending): void {
        for (let position: uint32 = 0; position < this.slots.count(); position += 1) {
            const slot = this.slots.at(position);
            const cell = ledger.storage.slot(slot);
            if (held.get(cell) !== null) this.needed.replace(slot.position, 1);
        }
    }

    // One for each copy that nothing needs.
    found(body: Body): Uint32Vector {
        let result = zeros(body.rows.operations.count());
        for (let row: uint32 = 0; row < result.count(); row += 1) {
            const operation = body.rows.operations.at(new Id<OperationRow>(row)).operation;
            if (!is<Copy>(operation) || !this.watches(operation.result)) continue;
            if (this.needed.at(operation.result.position) === 0) result.replace(row, 1);
        }
        return move(result);
    }
}
