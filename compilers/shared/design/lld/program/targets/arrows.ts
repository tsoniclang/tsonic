import { design } from "../../design.js";
import type { Id } from "../../base/identity/id.js";
import { type ClosureKey } from "../../core/storage/key.js";
import type { Program } from "../rows/program.js";

/** [lld] True if no slot, expression, call or requirement of the arrow names a parameter, read from its retained open types. Such an arrow is the same function in every application of the body around it. An arrow without open types is false. */
export function independent(program: Program, id: Id<ClosureKey>): boolean {
    design();
}
