import type { BodyRows } from "@core/bodies/body";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { Fillers, wholeSlot } from "@core/bodies/fillers";
import type { Verified } from "@core/bodies/verified";
import type { Call } from "@core/operations/call";
import { Copy } from "@core/operations/transfer";
import type { ExternalKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";

// Pair the operations, not the surrounding statements. The verifier has
// already checked every intervening argument, branch and suspension.
export function lending(program: Program, code: Verified): Uint32Vector {
    const rows: borrow<BodyRows> = code.body.rows;
    const fillers = new Fillers(rows);
    let pairs = zeros(rows.operations.count());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = rows.operations.at(id).operation;
        if (is<Call>(op)) inputs(program, code, fillers, op, pairs);
    }
    return move(pairs);
}

function inputs(program: Program, code: Verified, fillers: Fillers, call: Call, pairs: mut<Uint32Vector>): void {
    const rows: borrow<BodyRows> = code.body.rows;
    const target = call.target;
    for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
        const input = rows.taken.at(rows.pool.at(call.inputs, i));
        if (!is<Id<Slot>>(input)) continue;
        const loan = fillers.loan(input);
        if (loan === null) continue;
        const slot = wholeSlot(rows, loan.place);
        if (slot === null) continue;
        const source = fillers.source(slot);
        if (source === null || !code.facts.spare.at(source)) continue;
        // A widened owner has different storage. Its initializer is not
        // the representation of the value the call borrows.
        if (!is<Copy>(rows.operations.at(source).operation)) continue;
        // A retaining native input needs its own claim after the call.
        if (is<Id<ExternalKey>>(target) && program.rows.externals.at(target).rules.input(i).retained) continue;
        const by = fillers.source(input);
        if (by === null) continue;
        pairs.replace(source.position, by.position + 1);
        pairs.replace(by.position, source.position + 1);
    }
}
