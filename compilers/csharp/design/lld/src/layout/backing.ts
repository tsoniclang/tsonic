import { design } from "../design.js";
import { Shapes } from "./size.js";
import { Type } from "../tree/type.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Kind } from "@types/domains/domains";
import type { Program } from "@program/rows/program";

export function blockKind(kind: Kind): boolean {
    design();
}

export function nativeBlock(shapes: Shapes, type: TypeId): boolean {
    design();
}

/** [lld] The native type names Tsonic.Native.Owner and is a struct. */
export function structOwner(shapes: Shapes, type: TypeId): boolean {
    design();
}

export function wide(shapes: Shapes, id: TypeId): boolean {
    design();
}

export function backedElement(program: Program, id: TypeId, type: Type): boolean {
    design();
}
