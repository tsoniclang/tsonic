import { Id } from "@base/identity/id";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { categoryOwner } from "@source/facts";
import type { TypeRow } from "@types/rows/type-rows";
import { concat } from "../platform/format.js";
import type { Layout } from "../layout/layout.js";
import { codeProvider } from "./diagnostic.js";

// The first class of a library that asks for something that JavaScript does not have. An object of a library has no release
// and no copy that knows the types of the program.
export function checkOwners(program: Program, layout: Layout): Refusal | null {
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (!layout.shapes.closed(type)) continue;
        const row = program.classLayout(type);
        if (row === null) continue;
        const category = row.form.category;
        if (category === null || !category.same(categoryOwner)) continue;
        let problem: string | null = null;
        if (layout.releasing.has(type)) problem = " holds a value with a release, and JavaScript does not release what a library holds";
        else if (program.copies(type)) problem = " cannot be Copyable, because JavaScript does not copy an object of a library";
        if (problem !== null) return new Refusal(codeProvider, concat(row.name, problem), siteOf(program, row.origin));
    }
    return null;
}
