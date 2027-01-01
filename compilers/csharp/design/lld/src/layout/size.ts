import type { Product } from "./products.js";
import { Definitions } from "@program/targets/definitions";
import { design } from "../../design.js";
import { Addressed } from "./address.js";
import type { Selection } from "@program/targets/control/select";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import type { Type } from "../tree/type.js";
import type { Declarations } from "./platform.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] Give a union and the same union with null one placement and one size after both are measured. A cycle of either separates the payload of both. A size alone does so only if neither is addressed inline. */
function joinNullable(
    program: Program,
    addressed: Addressed,
    flags: mut<Uint32Vector>,
    sizes: mut<Uint32Vector>,
): void {
    design();
}

/** [lld] Choose one CLR layout per closed representation. Use binding.storage.requiresBacking. Never propagate list needs across loans. */
/** [lld] Combine direct inline field and arm dependencies with selected CLR type arguments over every closed product, fixed array and union, including unnamed carriers. Naming order must not restrict the graph. An argument and its owner in the same strongly connected component would require loading the constructed type through its own layout. Mark that application for a concrete declaration. Do not follow separated payloads or identity handles. */
export function circularApplications(shapes: Shapes, candidates: Map<uint32, Product>): Set<uint32> {
    design();
}

export class ShapeTable {
    /** [lld] One stem per closed type, shared by its whole end and pending action. */
    endNames: Map<uint32, string>;
    products: Map<uint32, Product>;
    /** [lld] Select the exact partition at construction and keep that choice for every target refinement. */
    readonly definitions: origins<Definitions, program | selected>;
    styleNames: boolean;
    readonly addressed: Addressed;
    readonly placement: Uint32Vector;
    readonly sizes: Uint32Vector;
    readonly platformEnd: Uint32Vector;
    /** [lld] Shared path classes of scheduled releases by actual type, including platform obligations. Zero means no planned end. */
    readonly releasePaths: Uint32Vector;
    indices: Uint32Vector;
    aggregates: Type[];
    payloads: Map<uint32, string>;

    constructor(program: Program, selected: Selection) {
        design();
    }
}

export class Shapes {
    readonly program: borrow<Program, program>;
    readonly table: borrow<ShapeTable, table>;
    readonly selected: borrow<Selection, selected>;
    readonly declarations: borrow<Declarations, declarations>;
    readonly owners: borrow<Map<uint32, string>, owners>;
    constructor(
        program: Program,
        table: ShapeTable,
        selected: Selection,
        owners: Map<uint32, string>,
        declarations: Declarations,
    ) {
        design();
    }
}

export function separate(shapes: Shapes, root: TypeId): boolean {
    design();
}

export function largePayload(shapes: Shapes, root: TypeId): boolean {
    design();
}

export function fits(shapes: Shapes, element: TypeId, count: uint32): boolean {
    design();
}

/** [lld] Group selected parameterless instance names by the final physical record declaration. Include the declaring type itself when it spells a storage operation. Give its storage operations one unoccupied suffix when a signature clashes. */
export function nameStorage(program: Program, selected: Selection, table: mut<ShapeTable>): void {
    design();
}
