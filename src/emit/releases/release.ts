import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import type { OperationRow } from "@core/operations/operation";
import { is, move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { releasedElement, type Releasing } from "@program/targets/releasing";

// A mutation can own the previous element even though it borrows the receiver.
export function releasedInputs(program: Program, code: Verified, releasing: Releasing): Uint32Vector {
    const count = code.body.rows.operations.count();
    let inputs = zeros(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const op = code.body.rows.operations.at(new Id<OperationRow>(i)).operation;
        if (!is<Call>(op)) continue;
        const element = releasedElement(program.types, op);
        if (element !== null && releasing.has(element)) inputs.replace(i, 1);
    }
    return move(inputs);
}
