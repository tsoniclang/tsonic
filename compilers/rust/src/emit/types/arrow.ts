import type { Dispatch } from "@program/targets/selection/dispatch";
import { BindingRef } from "@core/bodies/structure";
import { Call, FunctionValue as Written, Read } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import { kindCallable } from "@types/domains/domains";
import type { OutputStructs } from "../../selection/structs.js";
import type { Usage } from "../../tree/usage.js";
import {
    type PublishedExpression,
    Callable,
    Host,
    type Invocation,
    type SelectedBody,
    type Target,
} from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { type Environments, environmentName } from "../../layout/environment.js";
import type { Closure } from "@core/bodies/function";
import { Arity, Type } from "../../tree/type.js";
import { ClosureCase, FunctionValue } from "../../tree/expression.js";
import type { ClosureKey, ExternalKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import { receiverJob } from "../operations/job.js";
import { invocationEffect } from "../adapters/plain.js";
import { bodyExecutor, executorReference, valueExecutor } from "../../layout/driver.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { PairIndex } from "@base/identity/pair-index";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { resultPassing } from "../../layout/loan.js";
import { Lending } from "../../layout/origins.js";
import { arrowName, arrowPath, supplierTag } from "../../selection/names.js";
import { Arrow, Supplier } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import { Forms, contentType, lentType } from "./typing.js";

// Module order cannot decide whether to emit the body of a stored callback.
export function callDemand(usage: mut<Usage>, program: Program, layout: mut<Layout>, structs: OutputStructs): void {
    collectCalls(usage, new Forms(program, layout), structs);
    for (let i: uint32 = 0; i < layout.environments.variants.count(); i += 1) {
        const id = new Id<ClosureKey>(layout.environments.variants.rightAt(i));
        const type = program.closure(id).type;
        const body = layout.selection.facts.bodies.closure(id);
        if (
            layout.environments.independent(type, body) ||
            usage.invokes(arrowPath(type)) ||
            (usage.invokesShared(arrowPath(type)) && !layout.environments.mutates(id)) ||
            usage.invokes(layout.routines.closure(id))
        ) {
            layout.environments.variants.replaceAt(i, 0);
        }
    }
}

// The bridge invokes a job that it receives. The job itself names a written
// closure. It reaches a stored function through the call of its carrier.
function jobDemand(
    usage: mut<Usage>,
    forms: Forms,
    body: SelectedBody,
    call: Call<Use, Invocation>,
    target: Id<ExternalKey>,
): void {
    if (call.target.scopedWorker !== null) {
        return;
    }
    const first: uint32 = call.receiver === null ? 0 : 1;
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        if (!receiverJob(forms.program, target, first + i)) {
            continue;
        }
        const input = rowAt(call.inputs, i).expression;
        const given: borrow<PublishedExpression> = body.expression(input).kind;
        if (is<Written<Use>>(given) && is<Id<ClosureKey>>(given.functionId)) {
            usage.invoke(forms.layout.routines.closure(given.functionId));
            continue;
        }
        const type = body.expression(input).type;
        if (!forms.layout.arrow(forms.program, type).pointer) {
            usage.invoke(arrowPath(type));
        }
    }
}

function collectCalls(usage: mut<Usage>, forms: Forms, structs: OutputStructs): void {
    const selection: borrow<Selection> = forms.layout.selection;
    for (let i: uint32 = 0; i < structs.exposed; i += 1) {
        const type = structs.types.at(i);
        if (forms.program.types.kind(type).same(kindCallable)) {
            usage.invoke(arrowPath(type));
            const form = forms.layout.arrow(forms.program, type);
            if (form.readMethod(false)) {
                usage.invokeShared(arrowPath(type));
            }
        }
    }
    const host = new Host();
    for (let i: uint32 = 0; i < selection.facts.bodies.count; i += 1) {
        if (!selection.facts.index.body(i)) {
            continue;
        }
        const body = selection.body(i, host);
        for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
            const ref = body.expressionRef(j);
            const kind: borrow<PublishedExpression> = body.expression(ref).kind;
            if (!is<Call<Use, Invocation>>(kind)) {
                continue;
            }
            const target: borrow<Target> = kind.target.target;
            if (is<Id<ClosureKey>>(target)) {
                usage.invoke(forms.layout.routines.closure(target));
            }
            if (is<Id<ExternalKey>>(target)) {
                jobDemand(usage, forms, body, kind, target);
                continue;
            }
            const callee: borrow<Use | null> = kind.callee;
            if (!is<Callable>(target) || callee === null) {
                continue;
            }
            const value: borrow<PublishedExpression> = body.expression(callee.expression).kind;
            if (is<Read>(value) && is<BindingRef>(value.root) && body.binding(value.root).storage.directCallOnly) {
                continue;
            }
            const type = body.expression(callee.expression).type;
            const form = forms.layout.arrow(forms.program, type);
            if (form.pointer) {
                continue;
            }
            if (form.readMethod(target.exclusive)) {
                usage.invokeShared(arrowPath(type));
            } else {
                usage.invoke(arrowPath(type));
            }
        }
    }
    // A conversion stores a supplier. Only a call through that view invokes it.
    const pairs: borrow<Dispatch> = selection.facts.dispatch;
    let changed = true;
    while (changed) {
        changed = false;
        for (let i: uint32 = 0; i < pairs.callableCount(); i += 1) {
            const seen = arrowPath(pairs.seenType(i));
            const id = pairs.supplierType(i);
            const supplier = arrowPath(id);
            const shared = usage.invokesShared(seen);
            const separate = shared && forms.layout.arrow(forms.program, id).readMethod(false);
            if (separate && !usage.invokesShared(supplier)) {
                usage.invokeShared(supplier);
                changed = true;
            }
            if ((usage.invokes(seen) || (shared && !separate)) && !usage.invokes(supplier)) {
                usage.invoke(supplier);
                changed = true;
            }
        }
    }
}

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
        const storage = forms.layout.families.callbackScalar(id, i)
            ? new Type("&", tree.types.add(type), null, null)
            : type;
        const lent = lentType(tree, storage, lending, lending.input(i));
        inputs.append(tree.types.add(lent));
    }
    if (valueExecutor(forms.layout.selection, id)) {
        const executor = executorReference(tree, forms.layout.executorPath());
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
