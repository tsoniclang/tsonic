import { fieldAt } from "../../layout/class.js";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { TypeId } from "@types/rows/type-rows";

export function needsAddress(layout: Layout, type: TypeId, field: uint32): boolean {
    if (layout.requests.required.needsAddress(type.position, field)) {
        return true;
    }
    const program: borrow<Program> = layout.shapes.program;
    const fields = program.fieldsOf(type);
    if (fields === null || field >= fields.count) {
        return false;
    }
    const part = fieldAt(program, type, field);
    return part.content.owned() && layout.releasing.has(part.type);
}
