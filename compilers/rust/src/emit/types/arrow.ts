import type { Dispatch } from "@program/targets/selection/dispatch";
import { Host } from "@program/targets/control/bodies";
import type { Layout } from "../../layout/layout.js";
import { type Environments, environmentName } from "../../layout/environment.js";
import type { Closure } from "@core/bodies/function";
import { Arity, type Type } from "../../tree/type.js";
import { ClosureCase, FunctionValue } from "../../tree/expression.js";
import type { ClosureKey } from "@core/storage/key";
import { invocationEffect } from "../adapters/plain.js";
import { bodyExecutor, executorReference, valueExecutor } from "../../layout/driver.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { PairIndex } from "@base/identity/pair-index";
import type { borrow, mut, uint32 } from "@platform/core";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { resultPassing } from "../../layout/loan.js";
import { Lending } from "../../layout/origins.js";
import { arrowName, arrowPath, supplierTag } from "../../selection/names.js";
import { Arrow, Supplier } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import { type Forms, contentType, lentType } from "./typing.js";

export function arrow(tree: mut<Tree>, forms: Forms, id: TypeId, exposed: boolean): boolean {
    let inputs = new IdList<Type>();
    const origins = forms.program.types.resultBinding(id);
    const output = forms.program.types.resultType(id);
    let given = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < forms.program.types.parameterCount(id); i += 1) {
        given.append(forms.program.types.parameterType(id, i));
    }
    const lending = new Lending(forms.layout, output, origins, given, false);
    for (let i: uint32 = 0; i < given.count(); i += 1) {
        const type = contentType(tree, forms, given.at(i), forms.program.types.parameterAccess(id, i), false);
        if (type === null) {
            return false;
        }
        const lent = lentType(tree, type, lending, lending.input(i));
        inputs.append(tree.types.add(lent));
    }
    if (valueExecutor(forms.layout.selection, id)) {
        const executor = executorReference(tree, forms.layout);
        if (executor === null) {
            return false;
        }
        inputs.append(tree.types.add(executor));
    }
    const mode = resultPassing(forms.program.types.resultBinding(id).access);
    const bare = contentType(tree, forms, output, mode, false);
    if (bare === null) {
        return false;
    }
    const result = origins.count() !== 0 ? lentType(tree, bare, lending, lending.result()) : bare;
    const run = tree.types.run(inputs);
    let form = forms.layout.arrow(forms.program, id);
    form.bound = form.bound && exposed;
    if (exposed && !form.pointer) {
        tree.usage.plain(arrowPath(id));
    }
    const group = form.group;
    if (group !== null) {
        tree.queues.group(group, form.executor);
    }
    let suppliers = new IdList<Supplier>();
    const pairs: borrow<Dispatch> = forms.layout.selection.facts.dispatch;
    for (let i: uint32 = 0; i < pairs.callableCount(); i += 1) {
        if (!pairs.seenType(i).same(id)) {
            continue;
        }
        const from = pairs.supplierType(i);
        const source = forms.layout.arrow(forms.program, from);
        tree.usage.name(arrowPath(from));
        tree.usage.invoke(arrowPath(from));
        const base = forms.program.types.parameterCount(from);
        const count: uint32 = valueExecutor(forms.layout.selection, from) ? base + 1 : base;
        if (count > run.count) {
            return false;
        }
        suppliers.append(tree.suppliers.add(new Supplier(arrowName(from), supplierTag(from), source, count)));
    }
    const cases = tree.suppliers.run(suppliers);
    let row = new Arrow(arrowName(id), run, result, form, cases);
    row.scoped = given.count() !== 0 && forms.layout.environments.group(given.at(0)) && form.borrowed;
    row.firstCase = tree.closures.count();
    environments(tree, forms, id);
    row.afterCases = tree.closures.count();
    tree.items.add(row);
    return true;
}

// The callable carries the checked environment directly, with one
// indirection for retained storage. The variant fixes its invocation.
function environments(tree: mut<Tree>, forms: Forms, type: TypeId): void {
    const layout: borrow<Layout> = forms.layout;
    const records: borrow<Environments> = layout.environments;
    const names: borrow<PairIndex> = records.variants;
    for (let i: uint32 = 0; i < names.count(); i += 1) {
        if (names.leftAt(i) !== type.position) {
            continue;
        }
        const id = new Id<ClosureKey>(names.rightAt(i));
        const body = layout.selection.facts.bodies.closure(id);
        if (!tree.usage.constructs(environmentName(id)) || records.independent(type, body)) {
            continue;
        }
        const closure: borrow<Closure> = forms.program.closure(id);
        const action = invocationEffect(forms, layout.selection.body(body, new Host()));
        const arity = new Arity(
            closure.signature.inputs.count,
            valueExecutor(layout.selection, type),
            bodyExecutor(layout.selection, body),
        );
        const form = layout.arrow(forms.program, type);
        const entry = new FunctionValue(arrowPath(type), layout.routines.closure(id), arity, action, form);
        let item = new ClosureCase(entry, environmentName(id), form.group === null, records.lifetime(body, true));
        item.mutates = records.mutates(id);
        tree.closures.add(item);
    }
}
