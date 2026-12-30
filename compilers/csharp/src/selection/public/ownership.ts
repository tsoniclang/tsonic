import { identity } from "../../layout/class.js";
import type { TypeContents } from "@program/types/type-contents";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

export function needsHandle(program: Program, contents: TypeContents, type: TypeId): boolean {
    if (identity(program, type)) {
        return true;
    }
    if (!contents.hasRestrictedField(type) && !contents.hasExplicitHook(type)) {
        return false;
    }
    const row = program.classLayout(type);
    return row !== null && row.form.category === null && row.form.external === null && !row.form.device;
}
