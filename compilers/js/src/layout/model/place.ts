import type { Program } from "@program/rows/program";
import { Error, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Field } from "@core/storage/layout";

export function fieldAt(program: Program, owner: TypeId, position: uint32): Field {
    const record = program.recordLayout(owner);
    if (record !== null) {
        return program.field(program.at(record.fields, position));
    }
    const layout = program.classLayout(owner);
    if (layout === null) {
        throw new Error("Missing selected field owner");
    }
    return program.field(program.at(layout.fields, position));
}
