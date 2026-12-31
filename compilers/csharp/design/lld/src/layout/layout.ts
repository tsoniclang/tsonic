import type { Routine } from "../tree/routine.js";
import { Requirements } from "./requirements.js";
import { design } from "../../design.js";
import { type Shapes } from "./size.js";
import type { Program } from "@program/rows/program";
import { Releasing } from "@program/targets/releasing";
import type { TypeId } from "@types/rows/type-rows";
import { Type } from "../tree/type.js";

export class Layout {
    readonly shapes: borrow<Shapes, shapes>;
    readonly releasing: Releasing;
    /** [lld] Closed field ids with concrete cells, both owned sources and proved stored loans. */
    readonly loanCells: Set<uint32>;
    readonly test: boolean;
    requests: Requirements;
    /** [lld] Constant ids with reserved storage. Both module and lent constants register here when their cell is made. */
    cells: Set<uint32>;
    /** [lld] Parent declaration spelling and ordered capture spellings for each ordinary direct local method. */
    locals: Map<uint32, string[]>;
    /** [lld] Selected CLR caller type and reserved signatures. A receiver decision is final before its first body node. */
    executor: string;
    /** [lld] During the existing enumeration of selected dispatch arms, collect the input positions
     * whose selected formals require retained locations, by dispatch key. No receiver is counted
     * among the ordinary parameters of an interface slot. An indirect call and its dispatcher
     * consume the same set. The caller forwards its prepared location. Only when the selected
     * contract requires retention and there is no location does the ordinary storedLocation
     * path at the call site establish the backing. The dispatcher never creates a location.
     * Each arm takes it directly or reads its Value according to the emitted formal.
     */
    locations: Map<string, Set<uint32>>;
    detached: Set<uint32>;
    /** [lld] First declared method at each closed CLR member signature. */
    members: Map<string, uint32>;
    symbols: Set<string>;
    named: Set<uint32>;
    /** [lld] Release routines for closure environments, produced with their signatures and moved once into the module. */
    environments: Routine[];
    containers: Set<uint32>;
    policies: Set<uint32>;
    structs: TypeId[];
    /** [lld] The selected unions with null whose struct is that of the union without null. A recursive one still needs its own pending action. */
    nullable: Set<uint32>;
    widths: Set<uint32>;
    rawAddress: boolean;

    constructor(shapes: Shapes, test: boolean) {
        design();
    }

    /** [lld] Resolve the complete physical layout first. Then use the newly completed structs as a growing queue of declaration dependencies. Select only emitted arguments. Keep the active set exclusively for real layout dependencies. */
    select(this: mut<Layout>, program: Program, type: TypeId): Type | null {
        design();
    }

    worker(this: mut<Layout>, program: Program, payload: TypeId, pooled: boolean): Type | null {
        design();
    }
}
