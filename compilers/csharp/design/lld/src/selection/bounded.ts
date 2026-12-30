import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import type { Layout } from "../layout/layout.js";
import { Adapter } from "../tree/binding.js";
import type { Supplier } from "./names.js";

/** [lld] A call takes the platform form if its receiver, result or any ordinary input is a platform owner. One such input suffices even alongside scalar inputs. A call also takes this form when it needs an executor or an input has an executor rule. A submitted job has neither owner nor result. A job that a scope keeps takes that executor, a job for a new thread takes none. */
export function providerCall(program: Program, row: External, link: Supplier): boolean {
    design();
}

export function executorClass(program: Program, layout: Layout): string | null {
    design();
}

export function providerAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    link: Supplier,
): Adapter | null {
    design();
}
