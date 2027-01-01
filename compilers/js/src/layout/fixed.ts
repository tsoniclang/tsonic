import type { TypeContents } from "@program/types/type-contents";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type borrow, is, move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import {
    ArrayShape,
    HandleShape,
    ListShape,
    ObjectShape,
    ResourceShape,
    type Shape,
    type Shapes,
    SliceShape,
    ViewShape,
} from "./model/shape.js";

export class FixedTypes {
    private readonly changed: Uint32Vector;

    constructor(program: Program, shapes: Shapes, selected: Selection) {
        const contents: borrow<TypeContents> = selected.facts.contents;
        let changed = zeros(program.types.count());
        for (let i: uint32 = 0; i < changed.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (!shapes.closed(type)) {
                continue;
            }
            const shape = shapes.at(type);
            if (
                is<ResourceShape | ViewShape | HandleShape>(shape) ||
                open(program, shape) ||
                contents.changes(type) ||
                contents.hasExplicitHook(type) ||
                contents.hasRestrictedField(type)
            ) {
                changed.replace(i, 1);
            }
        }
        contents.named().spread(changed);
        this.changed = move(changed);
    }

    fixed(type: TypeId): boolean {
        return this.changed.at(type.position) === 0;
    }
}

function open(program: Program, shape: Shape): boolean {
    if (is<ArrayShape | ListShape | SliceShape>(shape)) {
        return true;
    }
    if (!is<ObjectShape>(shape)) {
        return false;
    }
    const fields = shape.fields;
    for (let position: uint32 = 0; position < fields.count; position += 1) {
        if (!program.field(program.at(fields, position)).frozen) {
            return true;
        }
    }
    return false;
}
