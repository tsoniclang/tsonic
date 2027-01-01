import type { Routine } from "../tree/routine.js";
import type { Attribute as Request } from "@program/rows/attributes";
import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";
import type { Struct } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import type { CSharpOptions } from "./options.js";

/** [lld] Only unaddressed scalars, managed handles, words and inline products without storage obligations can use value properties on a type with no record construction. An owned field with a physical release must accept a reference even in a type seen only as an argument. Respect every explicit native field, packed layout and attribute. */
export function applyAttributes(
    program: Program,
    options: CSharpOptions,
    layout: Layout,
    tree: mut<Tree>,
    types: mut<Struct[]>,
): Refusal | null {
    design();
}

/** [lld] Attach the selected member or parameter attributes and claim any exported symbol on the native signature. */
export function methodAttributes(
    program: Program,
    options: CSharpOptions,
    layout: mut<Layout>,
    method: mut<Routine>,
): Refusal | null {
    design();
}

/** [lld] Validate a scalar ABI for an actual selected library entry and reserve its unique C name once. Require Ordinary on the selected Host body for a synchronous native export. */
function symbol(program: Program, layout: mut<Layout>, row: Request, method: mut<Routine>): boolean {
    design();
}
