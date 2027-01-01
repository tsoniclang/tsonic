import { design } from "../../design.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./publication/select.js";

/** [lld]
 * Choose the payload stem once in shared. Leave absence, borrowing, target
 * spelling and scope collisions to the writer. Prefer the author's alias,
 * including its open declaration. Otherwise use a declared superset missing
 * one or two arms, preferring fewer omissions, then declaration source order.
 * Compare exact payload identities, ignoring absence. Name the omitted arms
 * after Without. For at most three arms join their names with Or.
 * For a larger union use the routine and the noun at its earliest source
 * place by logical module and offset. For a field use its declaring type
 * and field. Index places once, independently of selection order.
 */
export class UnionNames {
    constructor(program: Program, selected: Selection) {
        design();
    }
    name(program: Program, selected: Selection, sources: Uint32Vector, type: TypeId): string {
        design();
    }
}
