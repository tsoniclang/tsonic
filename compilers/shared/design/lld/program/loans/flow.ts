/** [lld]
 * Owns: `LoanFlow`: where each loan of a program comes from and goes to, and what is done through it
 * Excludes: whether a target needs an address
 */

import { design } from "../../design.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { DemandIndex } from "../rows/demand.js";
import { Outside } from "../types/outside.js";
import { BodyList } from "../rows/body-list.js";
import { LoanNodes } from "./nodes.js";
import type { LoanEdge } from "./table.js";
import type { Program } from "../rows/program.js";

export class LoanScope {
    readonly bodies: borrow<BodyList, bodies>;
    readonly outside: borrow<Outside, outside>;
    readonly index: borrow<DemandIndex, index>;

    constructor(bodies: BodyList, outside: Outside, index: DemandIndex) {
        design();
    }
}

export class LoanFlow {
    readonly nodes: LoanNodes;

    constructor(program: Program, scope: BodyList | LoanScope) {
        design();
    }

    replaced(node: uint32): boolean {
        design();
    }
    changed(node: uint32): boolean {
        design();
    }
    compared(node: uint32): boolean {
        design();
    }
    owned(node: uint32): boolean {
        design();
    }

    edgeCount(): uint32 {
        design();
    }
    /** [lld] Read the zero-based position. Subtract one from a nonzero traversal cursor only here. */
    edge(position: uint32): LoanEdge {
        design();
    }

    firstFrom(node: uint32): uint32 {
        design();
    }
    /** [lld] Pass the preceding nonzero cursor unchanged. Zero ends the traversal. */
    nextFrom(edge: uint32): uint32 {
        design();
    }
    firstTo(node: uint32): uint32 {
        design();
    }
    /** [lld] Pass the preceding nonzero cursor unchanged. Zero ends the traversal. */
    nextTo(edge: uint32): uint32 {
        design();
    }

    crossings(): Uint32Vector {
        design();
    }

    towardsOrigins(marks: mut<Uint32Vector>, stops: Uint32Vector): void {
        design();
    }
}
