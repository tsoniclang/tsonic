import { BorrowExecutor, OwnExecutor } from "../tree/choices.js";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId } from "@types/rows/type-rows";
import { type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Layout } from "./layout.js";
import { Binding, LocalName } from "../tree/binding.js";
import { type Expression, Adapt } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import { Parameter, Type } from "../tree/type.js";

// An SA program has no described executor. Its existing signatures stay intact.
export function bodyExecutor(selection: Selection, body: uint32): boolean {
    return selection.facts.driver.executor !== null && selection.facts.needsExecutor(body);
}

export function valueExecutor(selection: Selection, type: TypeId): boolean {
    return selection.facts.driver.executor !== null && selection.facts.needsExecutorValue(type);
}

export function externalExecutor(program: Program, selection: Selection, id: ExternalId): boolean {
    const effects = program.external(id).rules.effects;
    if (effects.runtime !== null) {
        return effects.needsExecutor;
    }
    return selection.facts.driver.executor !== null && selection.facts.needsExecutorExternal(id);
}

export function caller(tree: mut<Tree>): Id<Binding> {
    return tree.bindings.add(new Binding(null, new LocalName("executor", true, false), false, null));
}

// Append after source parameters so a method receiver remains first.
export function callerParameter(
    tree: mut<Tree>,
    layout: Layout,
    inputs: mut<IdList<Parameter>>,
    held: boolean,
): Id<Binding> | null {
    const executor = layout.selection.facts.driver.executor;
    const type =
        held && executor !== null
            ? new Type(layout.structs.path(executor), null, null, null)
            : executorReference(tree, layout);
    if (type === null) {
        return null;
    }
    const binding = caller(tree);
    inputs.append(tree.parameters.add(new Parameter(binding, type)));
    return binding;
}

export function executorReference(tree: mut<Tree>, layout: Layout): Type | null {
    const type = layout.selection.facts.driver.executor;
    if (type === null) {
        return null;
    }
    const owner = tree.types.add(new Type(layout.structs.path(type), null, null, null));
    return new Type("&", owner, null, null);
}

export function callerArgument(tree: mut<Tree>, inputs: mut<IdList<Expression>>, held: boolean): void {
    const binding = caller(tree);
    const value = tree.read(binding);
    inputs.append(tree.expressions.add(new Adapt(value, held ? new OwnExecutor() : new BorrowExecutor())));
}
