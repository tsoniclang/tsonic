import { effectNever, type Contract } from "@program/targets/needs/range";
import { BorrowExecutor, OwnExecutor } from "../tree/choices.js";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId } from "@types/rows/type-rows";
import { type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Binding, LocalName } from "../tree/binding.js";
import { type Expression, Adapt } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import { Parameter, Type } from "../tree/type.js";

export function contractExecutor(selection: Selection, contract: Contract): boolean {
    return selection.facts.driver.executor !== null && contract.executor !== effectNever;
}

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
    path: string | null,
    inputs: mut<IdList<Parameter>>,
    held: boolean,
): Id<Binding> | null {
    const type = held && path !== null ? new Type(path, null, null, null) : executorReference(tree, path);
    if (type === null) {
        return null;
    }
    const binding = caller(tree);
    inputs.append(tree.parameters.add(new Parameter(binding, type)));
    return binding;
}

export function executorReference(tree: mut<Tree>, path: string | null): Type | null {
    if (path === null) {
        return null;
    }
    const owner = tree.types.add(new Type(path, null, null, null));
    return new Type("&", owner, null, null);
}

export function callerArgument(tree: mut<Tree>, inputs: mut<IdList<Expression>>, held: boolean): void {
    const binding = caller(tree);
    const value = tree.read(binding);
    inputs.append(tree.expressions.add(new Adapt(value, held ? new OwnExecutor() : new BorrowExecutor())));
}
