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

/** [lld] Include physical field, fixed-array and union dependencies, also for anonymous layouts. Load only the varying arguments of actual shared declarations after member and dependency selection. Return only applications with a remaining argument edge in their own strongly connected component. Separated payloads and identity handles stop the walk. */
/** [lld] For a cyclic argument test the closed record's own fields for fixed scalar layout. Cut a direct inline occurrence only within its component and only with a negative Selection.fieldNeedsPlace or Selection.armNeedsPlace for the exact projection. Exclude fixed arrays, dependent fields, explicit layouts and identity storage. Repeat the component walk with just those edges cut. Record the physical owners on the application, retaining every logical type. */
export function circularApplications(shapes: Shapes, candidates: mut<Map<uint32, Product>>): Set<uint32> {
    design();
}

/** [lld] Choose one CLR layout per closed representation. Use binding.storage.requiresBacking. Never propagate list needs across loans. */
export class ShapeTable {
    /** [lld] The selected field cells are known before member grouping. Use them for each call and declaration. */
    loanCells: Set<uint32>;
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
