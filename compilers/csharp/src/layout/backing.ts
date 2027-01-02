import { fits, Shapes } from "./size.js";
import { inlineCount, ownStruct, platformOwner } from "./class.js";
import { Type } from "../tree/type.js";
import type { TypeId } from "@types/rows/type-rows";
import { kindArray, kindCallable, kindInterface, kindList, produces } from "@types/domains/domains";
import type { Kind } from "@types/domains/domains";
import { roleSimdPacked } from "@source/facts";
import type { Program } from "@program/rows/program";
import type { ClassLayout } from "@core/storage/layout";
// How .NET stores a type: in a struct of ours, in a block of the runtime, or in fields beside each other.
export function blockKind(kind: Kind): boolean {
    return kind.same(kindArray) || kind.same(kindList);
}

export function nativeBlock(shapes: Shapes, type: TypeId): boolean {
    const kind = shapes.program.types.kind(type);
    if (kind.same(kindInterface) || kind.same(kindCallable)) {
        return shapes.selected.facts.hasDuty(type) || shapes.table.platformEnd.at(type.position) !== 0;
    }
    return produces(kind) || blockKind(kind);
}

export function structOwner(shapes: Shapes, type: TypeId): boolean {
    const row: borrow<ClassLayout | null> = shapes.program.classLayout(type);
    const key = row === null ? null : row.form.external;
    return key !== null && platformOwner(shapes.program, type) && shapes.declarations.value(key);
}

// A policy releases one complete value. A nested container has its own
// policy id, distinct from the one inside its closed CLR type.
export function wide(shapes: Shapes, id: TypeId): boolean {
    const program: borrow<Program> = shapes.program;
    const count = inlineCount(program, id);
    const row = program.classLayout(id);
    return (
        count !== null &&
        row !== null &&
        !roleSimdPacked.same(row.form.runtime) &&
        !fits(shapes, program.types.argument(id, 0), count)
    );
}

// A file provider can keep an unmanaged descriptor only when its
// complete physical value has a duplicate and release implementation.
export function backedElement(program: Program, id: TypeId, type: Type): boolean {
    if (program.types.kind(id).same(kindArray)) {
        return type.plainCollection();
    }
    return ownStruct(program, id) && type.copyMethod() && !type.indirect;
}
