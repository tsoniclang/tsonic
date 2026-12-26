import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { Inputs } from "@core/bodies/inputs";
import type { Verified } from "@core/bodies/verified";
import { move, type uint32 } from "@platform/core";

// Keep exact counts through the two receiver loans and one list transfer.
export function uses(code: Verified): Uint32Vector {
    let counts = zeros(code.body.rows.slots.count());
    let inputs = new Inputs();
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        inputs.read(code.body.rows, code.body.rows.operations.at(id).operation);
        for (let j: uint32 = 0; j < inputs.count(); j += 1) {
            const slot = inputs.at(j).slot;
            const count = counts.at(slot.position);
            if (count < 4) counts.replace(slot.position, count + 1);
        }
    }
    return move(counts);
}
