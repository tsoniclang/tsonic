import { design } from "../design.js";
import { PairIndex } from "@base/identity/pair-index";
import type { SelectedBody } from "@program/targets/control/bodies";
import { Generics } from "./generic/classes.js";
import { Routines } from "./generic/routines.js";
import { Definitions } from "@program/targets/definitions";
import { Addressed } from "./address.js";
import type { Selection } from "@program/targets/publication/select";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import type { Type } from "../tree/type.js";
import { type Declarations } from "./platform.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

function openLists(program: Program, selected: Selection, routines: Routines): Set<uint32> {
    design();
}

/** [lld] Choose one CLR layout per closed representation. Use binding.storage.requiresBacking. Never propagate list needs across loans. */
export class ShapeTable {
    /** [lld] The selected field cells are known before member grouping. Use them for each call and declaration. */
    loanCells: Set<uint32>;
    /** [lld] One stem per closed type, shared by its whole end and pending action. */
    endNames: Map<uint32, string>;
    formNames: Map<uint32, string>;
    generics: Generics;
    interiors: PairIndex;
    readonly routines: origins<Routines, program | selected>;
    /** [lld] Select the exact partition at construction and keep that choice for every target refinement. */
    readonly definitions: origins<Definitions, program | selected>;
    /** [lld] The storage groups of lists that a body for several applications keeps under a type with a parameter. That body writes ListBlock<T, TItems>, so every list of the group does, also in a caller with closed types. */
    readonly openLists: Set<uint32>;
    styleNames: boolean;
    readonly addressed: Addressed;
    readonly placement: Uint32Vector;
    readonly sizes: Uint32Vector;
    readonly platformEnd: Uint32Vector;
    /** [lld] One for a type whose end has something to do, in the program or on the platform. */
    readonly released: Uint32Vector;
    indices: Uint32Vector;
    aggregates: Type[];
    payloads: Map<uint32, string>;

    constructor(program: Program, selected: Selection, style: boolean) {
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

    body(number: uint32): borrow<SelectedBody, this> {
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

/** [lld] Give a union and the same union with null one placement and one size after both are measured. A cycle of either separates the payload of both. A size alone does so only if neither is addressed inline. */
function joinNullable(
    program: Program,
    addressed: Addressed,
    flags: mut<Uint32Vector>,
    sizes: mut<Uint32Vector>,
): void {
    design();
}
