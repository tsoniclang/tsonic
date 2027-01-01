/** [lld]
 * Owns: Selected hidden argument and its Rust type.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId } from "@types/rows/type-rows";
import { type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Layout } from "./layout.js";
import { Binding } from "../tree/binding.js";
import { type Expression } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import { Parameter, Type } from "../tree/type.js";

export function bodyExecutor(selection: Selection, body: uint32): boolean {
    design();
}

export function valueExecutor(selection: Selection, type: TypeId): boolean {
    design();
}

/** [lld] Use the shared demand of the generated provider adapter. A runtime operation keeps its declared executor argument. */
export function externalExecutor(program: Program, selection: Selection, id: ExternalId): boolean {
    design();
}

export function caller(tree: mut<Tree>): Id<Binding> {
    design();
}

export function callerParameter(
    tree: mut<Tree>,
    layout: Layout,
    inputs: mut<IdList<Parameter>>,
    held: boolean,
): Id<Binding> | null {
    design();
}

export function executorReference(tree: mut<Tree>, layout: Layout): Type | null {
    design();
}

export function callerArgument(tree: mut<Tree>, inputs: mut<IdList<Expression>>, held: boolean): void {
    design();
}
