import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import type { Selection } from "@program/targets/selection/selection";
import type { TypeId } from "@types/rows/type-rows";
import { type mut, type uint32 } from "@platform/core";
import type { Driver } from "@program/rows/driver";
import type { Program } from "@program/rows/program";
import type { Layout } from "../layout/layout.js";
import { Binding, LocalName } from "../tree/binding.js";
import type { Expression } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import { Parameter, Type } from "../tree/type.js";

// An SA program has no described executor. Its existing signatures stay intact.
export function bodyExecutor(selection: Selection, body: uint32): boolean {
    return selection.driver.executor !== null && selection.needsExecutor(body);
}

export function valueExecutor(selection: Selection, type: TypeId): boolean {
    return selection.driver.executor !== null && selection.needsExecutorValue(type);
}

export function externalExecutor(driver: Driver, program: Program, id: ExternalId): boolean {
    const suspend = driver.suspend;
    const uncaught = driver.uncaught;
    return program.external(id).rules.effects.needsExecutor ||
        (suspend !== null && suspend.same(id)) || (uncaught !== null && uncaught.same(id));
}

export function caller(tree: mut<Tree>): Id<Binding> {
    return tree.bindings.add(new Binding(0, new LocalName("ts0_executor", true, true), false, null));
}

// Append after source parameters so a method receiver remains first.
export function callerParameter(tree: mut<Tree>, layout: Layout, inputs: mut<IdList<Parameter>>): Id<Binding> | null {
    const type = executorReference(tree, layout);
    if (type === null) return null;
    const binding = caller(tree);
    inputs.append(tree.parameters.add(new Parameter(binding, type)));
    return binding;
}

export function executorReference(tree: mut<Tree>, layout: Layout): Type | null {
    const type = layout.selection.driver.executor;
    if (type === null) return null;
    const owner = tree.types.add(new Type(layout.structs.path(type), null, null, null));
    return new Type("&", owner, null, null);
}

export function callerArgument(tree: mut<Tree>, inputs: mut<IdList<Expression>>): void {
    const binding = caller(tree);
    inputs.append(tree.read(binding));
}
