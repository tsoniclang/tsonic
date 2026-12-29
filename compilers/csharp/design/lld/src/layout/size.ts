import { design } from "../../design.js";
import { Addressed } from "./address.js";
import { type StorageUses } from "@program/targets/selection/storage";
import type { Selection } from "@program/targets/selection/selection";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import type { Type } from "../tree/type.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

export class ShapeTable {
    readonly addressed: Addressed;
    readonly uses: StorageUses;
    readonly placement: Uint32Vector;
    readonly sizes: Uint32Vector;
    readonly platformEnd: Uint32Vector;
    indices: Uint32Vector;
    aggregates: Type[];

    constructor(program: Program, selected: Selection) {
        design();
    }
}

export class Shapes {
    readonly program: borrow<Program, program>;
    readonly table: borrow<ShapeTable, table>;
    readonly selected: borrow<Selection, selected>;
    readonly declarations: borrow<Map<string, string>, declarations>;
    readonly owners: borrow<Map<uint32, string>, owners>;
    constructor(
        program: Program,
        table: ShapeTable,
        selected: Selection,
        owners: Map<uint32, string>,
        declarations: Map<string, string>,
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
