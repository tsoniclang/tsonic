/** [lld]
 * Number the ordered sequence of type identities required by a written body.
 * Start with the closed uint32 of each reachable open read. Append the preceding
 * pass's nonempty sequence at each direct callee, keeping the call positions distinct
 * from direct reads. Zero means no such operation. Number equal prefixes alike in
 * first encounter order. Recursive calls refer to a number, never a nested traversal.
 * The reads inside an arrow count for the routine that creates it. The first contributing
 * expression of the routine, or the one that creates the arrow, identifies the reason for the split.
 */
import { design } from "../../design.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { PairIndex } from "../../base/identity/pair-index.js";
import type { TemplateTypes } from "../../core/bodies/body.js";
import type { borrow, mut, uint32 } from "../../platform/core.js";
import type { Program } from "../rows/program.js";
import type { SelectedBody } from "./control/bodies.js";

export class TypeKeys {
    private readonly prior: borrow<Uint32Vector, prior>;
    private edges: PairIndex;
    private prefix: uint32;
    private arrow: uint32;
    private depth: uint32;
    first: uint32;
    constructor(prior: Uint32Vector) {
        design();
    }
    start(this: mut<TypeKeys>): void {
        design();
    }
    enter(this: mut<TypeKeys>, expression: uint32): void {
        design();
    }
    leave(this: mut<TypeKeys>): void {
        design();
    }
    include(this: mut<TypeKeys>, program: Program, body: SelectedBody, open: TemplateTypes): void {
        design();
    }
    forward(this: mut<TypeKeys>, expression: uint32, callee: uint32): void {
        design();
    }
    key(): uint32 {
        design();
    }
}
