import { design } from "../../design.js";
import type { Id } from "../../base/identity/id.js";
import { type ClosureKey } from "../../core/storage/key.js";
import type { Program } from "../rows/program.js";

/** [lld] True if no slot, expression, call, requirement, type identity or compile-time choice of the arrow names a parameter, read from its retained open types, and the same holds for each arrow inside it. Such an arrow is the same function in every application of the body around it. An arrow without open types is false. */
export function independent(program: Program, id: Id<ClosureKey>): boolean {
    design();
}
