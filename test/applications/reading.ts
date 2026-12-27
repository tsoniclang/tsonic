import { Id } from "@base/identity/id";
import type { OperationRow } from "@core/operations/operation";
import type { InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Verified } from "@core/bodies/verified";
import { inputSlot } from "../../src/layout/model/input.js";
import type { borrow, uint32 } from "@platform/core";
import { directNext } from "../../src/emit/control/next.js";

export function immediate(program: Program, operation: uint32): uint32 | null {
    const next = directNext(program.instance(new Id<InstanceKey>(0)).code, new Id<OperationRow>(operation));
    return next === null ? null : next.position;
}

export function expressionInputs(program: Program, operation: uint32): uint32 {
    const code: borrow<Verified> = program.instance(new Id<InstanceKey>(0)).code;
    const uses = code.uses(new Id<OperationRow>(operation));
    let count: uint32 = 0;
    for (let index: uint32 = 0; index < uses.count; index += 1) {
        if (inputSlot(code, code.use(code.at(uses, index))) !== null) count += 1;
    }
    return count;
}
