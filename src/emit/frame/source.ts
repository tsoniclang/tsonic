import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { Inputs } from "@core/bodies/inputs";
import type { Verified } from "@core/bodies/verified";
import { lateNesting, type Nesting } from "@program/reads/nesting";
import type { TypeContents } from "@program/types/type-contents";
import type { SlotId } from "@core/storage/slot";
import { Borrow, Copy } from "@core/operations/transfer";
import { is, move, type uint32 } from "@platform/core";

// Every appended value adds another receiver loan. Count the whole suffix.
export class Uses {
    private readonly counts: Uint32Vector;
    private readonly nesting: Nesting | null;

    constructor(contents: TypeContents, code: Verified) {
        let copy = false;
        let loan = false;
        let counts = zeros(code.body.rows.slots.count());
        let inputs = new Inputs();
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.rows.operations.at(id).operation;
            if (is<Copy>(op) && !op.written) copy = true;
            if (is<Borrow>(op) && op.access.read()) loan = true;
            inputs.read(code.body.rows, op);
            for (let j: uint32 = 0; j < inputs.count(); j += 1) {
                const slot = inputs.at(j).slot;
                const count = counts.at(slot.position);
                if (count < 0xffff_ffff) counts.replace(slot.position, count + 1);
            }
        }
        this.counts = move(counts);
        this.nesting = copy && loan ? lateNesting(contents, code) : null;
    }

    nests(id: SlotId): boolean { return this.nesting !== null && this.nesting.nests(id); }
    at(position: uint32): uint32 { return this.counts.at(position); }
}
