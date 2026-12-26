import type { Id } from "@base/identity/id";
import type { Program } from "@program/rows/program";
import { kindArray, kindList } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { uint32 } from "@platform/core";
import type { Expression } from "../../tree/expression.js";
import { onlyArm } from "../../layout/union.js";
import { Destroy } from "../../tree/statement.js";

// A list visits each owned element in reverse. Its buffer remains owned by Rust.
export function release(program: Program, type: TypeId, value: Id<Expression>): Destroy {
    let depth: uint32 = 0;
    let item = type;
    for (;;) {
        const payload = onlyArm(program, item);
        if (payload !== null) item = payload;
        else if (program.types.kind(item).same(kindList) || program.types.kind(item).same(kindArray)) item = program.types.argument(item, 0);
        else break;
        depth += 1;
    }
    return new Destroy(value, depth, false);
}
