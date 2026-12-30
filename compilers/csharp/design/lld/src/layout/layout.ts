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
    readonly sourceRoot: string;
    readonly test: boolean;
    requests: Requirements;
    /** [lld] Constant ids with reserved storage. Both module and lent constants register here when their cell is made. */
    cells: Set<uint32>;
    /** [lld] Parent declaration spelling and ordered capture spellings for each ordinary direct local method. */
    locals: Map<uint32, string[]>;
    /** [lld] Selected CLR caller type and reserved signatures. A receiver decision is final before its first body node. */
    executor: string;
    detached: Set<uint32>;
    members: Set<string>;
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

    constructor(shapes: Shapes, test: boolean, sourceRoot: string) {
        design();
    }

    select(this: mut<Layout>, program: Program, type: TypeId): Type | null {
        design();
    }

    worker(this: mut<Layout>, program: Program, payload: TypeId, pooled: boolean): Type | null {
        design();
    }
}
