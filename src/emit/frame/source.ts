import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { Inputs } from "@core/bodies/inputs";
import type { Verified } from "@core/bodies/verified";
import type { OperationRow } from "@core/operations/operation";
import { move, type uint32 } from "@platform/core";

// Saturate at two. Only the distinction between unique and repeated reads matters.
export function uses(code: Verified): Uint32Vector {
    let counts = zeros(code.body.rows.slots.count());
    let inputs = new Inputs();
    for (let i: uint32 = 0; i < code.body.rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        if (!code.reached(id)) continue;
        inputs.read(code.body.rows, code.body.rows.operations.at(id).operation);
        for (let j: uint32 = 0; j < inputs.count(); j += 1) {
            const slot = inputs.at(j).slot;
            if (counts.at(slot.position) < 2) counts.replace(slot.position, counts.at(slot.position) + 1);
        }
    }
    return move(counts);
}
