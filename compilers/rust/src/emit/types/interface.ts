import { Host } from "@program/targets/control/bodies";
import type { Requirement } from "@core/storage/layout";
import { bodyExecutor, executorReference } from "../../layout/driver.js";
import { sendable, shareable } from "@names/declarations/standard";
import { invocationEffect } from "../adapters/plain.js";
import type { Releasing } from "@program/targets/releasing";
import type { CallSignature } from "@core/storage/signature";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { concat, decimal } from "../../platform/format.js";
import { IdList } from "@base/identity/list";
import type { DeliveryKey, InstanceId } from "@core/storage/key";
import type { borrow, mut, uint32 } from "@platform/core";
import { kindSlice } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { viewName } from "../../layout/view.js";
import { routinePath } from "../../selection/members.js";
import { signatureLoan, separateContent } from "../../layout/origins.js";
import { SliceView, Trait, TraitCall, TraitEnd, TraitMethod } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { type Forms, contentType, valueType } from "./typing.js";

function method(
    tree: mut<Tree>,
    forms: Forms,
    signature: CallSignature,
    id: InstanceId | null,
    key: Id<Requirement>,
): TraitMethod | null {
    // Provided functions take the concrete receiver as their first ordinary input.
    if (signature.inputs.count === 0) {
        return null;
    }
    const receiver = forms.program.input(forms.program.at(signature.inputs, 0));
    const access = receiver.content.owned() ? "owned" : receiver.content.mutable() ? "mut" : "read";
    let inputs = new IdList<Type>();
    for (let i: uint32 = 1; i < signature.inputs.count; i += 1) {
        const input = forms.program.input(forms.program.at(signature.inputs, i));
        const loan = signatureLoan(forms.program, forms.layout, signature, i);
        let type = contentType(tree, forms, input.type, input.content, loan.bound);
        if (type === null) {
            return null;
        }
        type.address = loan.address;
        type.content = loan.content;
        type.separate = loan.separate;
        inputs.append(tree.types.add(type));
    }
    const plain = forms.layout.plainMethod(forms.program, key);
    const receives = forms.layout.requirementExecutor(key);
    if (receives) {
        const executor = executorReference(tree, forms.layout);
        if (executor === null) {
            return null;
        }
        inputs.append(tree.types.add(executor));
    }
    let result = contentType(
        tree,
        forms,
        signature.result,
        signature.content,
        forms.program.types.binding(signature.origins).count() !== 0,
    );
    if (result === null) {
        return null;
    }
    result.separate = separateContent(forms.layout, signature.result, forms.program.types.binding(signature.origins));
    const run = tree.types.run(inputs);
    if (id === null) {
        let item = new TraitMethod(null, run, result, access, plain);
        item.borrowsSelf = signatureLoan(forms.program, forms.layout, signature, 0).bound;
        return item;
    }
    const instance = forms.program.instance(id);
    const path = routinePath(forms.layout.routines.at(id));
    const body = forms.layout.selection.facts.bodies.instance(id);
    const forwards = bodyExecutor(forms.layout.selection, body);
    if (forwards && !receives) {
        return null;
    }
    const count = forwards ? signature.inputs.count : signature.inputs.count - 1;
    const call = new TraitCall(
        path,
        invocationEffect(forms, forms.layout.selection.body(body, new Host())),
        false,
        count,
    );
    let item = new TraitMethod(call, run, result, access, plain);
    item.borrowsSelf = signatureLoan(forms.program, forms.layout, signature, 0).bound;
    return item;
}

// Requirements declare the trait. Deliveries supply only concrete implementations.
export function trait(tree: mut<Tree>, forms: Forms, id: TypeId, deliveries: IdList<DeliveryKey>): boolean {
    const layout = forms.program.interfaceLayout(id);
    if (layout === null) {
        return false;
    }
    let declarations = new IdList<TraitMethod>();
    for (let j: uint32 = 0; j < layout.requirements.count; j += 1) {
        const key = forms.program.requirementAt(id, j);
        const signature = forms.program.requirement(key).signature;
        const item = method(tree, forms, signature, null, key);
        if (item === null) {
            return false;
        }
        declarations.append(tree.methods.add(item));
    }
    const declared = tree.methods.run(declarations);
    const plan: borrow<Releasing> = forms.layout.releasing;
    const walk = plan.group(id) !== null;
    let finish = new TraitEnd(false, plan.throws(id), walk, false, forms.layout.releaseExecutor(id));
    finish.group = plan.group(id);
    let declaration = new Trait(viewName(id), null, declared, finish);
    declaration.lifetime = forms.layout.lifetime(id);
    declaration.send = forms.program.threadQualified(id, sendable);
    declaration.sync = forms.program.threadQualified(id, shareable);
    let parents = new IdList<string>();
    const views: borrow<PairIndex> = forms.layout.environments.views;
    for (let i: uint32 = 0; i < views.count(); i += 1) {
        if (views.rightAt(i) !== id.position || views.valueAt(i) === 0) {
            continue;
        }
        parents.append(tree.parents.add(viewName(new Id<TypeRow>(views.leftAt(i)))));
    }
    declaration.parents = tree.parents.run(parents);
    tree.items.add(declaration);
    return deliver(tree, forms, id, deliveries, declaration);
}

function inherited(forms: Forms, source: TypeId, slot: uint32, method: TraitMethod): TraitMethod | null {
    const key = forms.program.requirementAt(source, slot);
    const plain = forms.layout.plainMethod(forms.program, key);
    const arity = forms.program.requirement(key).signature.inputs.count;
    const count = forms.layout.requirementExecutor(key) ? arity : arity - 1;
    if (count > method.inputs.count) {
        return null;
    }
    if (method.plain && !plain) {
        return null;
    }
    const path = concat(viewName(source), concat("::call_", decimal(slot)));
    const call = new TraitCall(path, !plain, true, count);
    let forwarded = new TraitMethod(call, method.inputs, method.result, method.receiver, method.plain);
    forwarded.borrowsSelf = method.borrowsSelf;
    return forwarded;
}

function deliver(
    tree: mut<Tree>,
    forms: Forms,
    id: TypeId,
    deliveries: IdList<DeliveryKey>,
    declaration: Trait,
): boolean {
    let implemented = new PairIndex();
    const plan: borrow<Releasing> = forms.layout.releasing;
    const walk = declaration.end.walk;
    for (let i: uint32 = 0; i < deliveries.count(); i += 1) {
        const row = forms.program.delivery(deliveries.at(i));
        const direct = row.seen.same(id);
        if (!direct && forms.layout.environments.views.lookup(id.position, row.seen.position) === null) {
            continue;
        }
        if (implemented.insert(row.concrete.position, 0, 1) !== null) {
            continue;
        }
        const type = valueType(tree, forms, row.concrete);
        if (type === null) {
            return false;
        }
        const slice = forms.program.types.kind(row.concrete).same(kindSlice);
        if (slice) {
            tree.items.add(new SliceView(declaration, type));
        }
        let methods = new IdList<TraitMethod>();
        for (let j: uint32 = 0; j < row.functions.count; j += 1) {
            if (!direct) {
                const slot = tree.methods.at(tree.methods.item(declaration.methods, j));
                const forward = inherited(forms, row.seen, j, slot);
                if (forward !== null) {
                    methods.append(tree.methods.add(forward));
                    continue;
                }
            }
            const key = forms.program.at(row.functions, j);
            const requirement = forms.program.requirementAt(id, j);
            const entry = method(tree, forms, forms.program.instance(key).signature, key, requirement);
            if (entry === null) {
                return false;
            }
            methods.append(tree.methods.add(entry));
        }
        const run = tree.methods.run(methods);
        const targetGroup = plan.group(row.concrete);
        const group = plan.group(id);
        let end = new TraitEnd(
            !slice && plan.has(row.concrete),
            plan.throws(row.concrete),
            walk,
            walk && targetGroup !== null && group !== null && targetGroup === group,
            declaration.end.executor,
        );
        end.group = declaration.end.group;
        end.forwards = forms.layout.releaseExecutor(row.concrete) !== null;
        if (end.forwards && end.executor === null) {
            return false;
        }
        tree.items.add(new Trait(viewName(id), type, run, end));
    }
    return true;
}
