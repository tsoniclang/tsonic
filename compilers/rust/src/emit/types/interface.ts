import { memberRead, contractRead } from "../../layout/union.js";
import { readSelector } from "../../layout/questions.js";
import { questionTraits } from "./questions.js";
import { effectNever, type Contract } from "@program/targets/needs/range";
import { joinTraits } from "./joins.js";
import { familyTraits } from "./constructors.js";
import { evaluationTraits, contexts } from "./evaluations.js";
import { Witness } from "../../layout/bounds.js";
import { overloadSelector } from "@program/targets/needs/need";
import { contractType, traitBounds, predicateArgument, structParameters } from "./generic.js";
import { parameter, wrapped, type Forms, contentType, lentType, valueType } from "./typing.js";
import { rowAt, rowCount } from "@platform/list";
import { definitionHome, type OutputModules } from "../../selection/modules.js";
import { Host } from "@program/targets/control/bodies";
import type { Requirement } from "@core/storage/layout";
import { bodyExecutor, contractExecutor, executorReference } from "../../layout/driver.js";
import { sendable, shareable } from "@names/declarations/standard";
import { invocationEffect } from "../adapters/plain.js";
import type { Releasing } from "@program/targets/releasing";
import type { CallSignature } from "@core/storage/signature";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { operationName, requirementName } from "../../selection/names.js";
import { concat, decimal } from "../../platform/format.js";
import { IdList } from "@base/identity/list";
import { type DeliveryKey, type InstanceId, OverloadKey, RequirementKey } from "@core/storage/key";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import { kindSlice, kindString } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { routinePath } from "../../selection/members.js";
import { signatureLending } from "../../layout/origins.js";
import { SliceView, Trait, TraitCall, TraitEnd, TraitMethod } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";

function selectorType(index: uint32): Type {
    return index === 0 ? new Type("Self", null, null, null) : parameter(index - 1);
}

function memberName(forms: Forms, key: Id<Requirement> | Witness): string {
    if (!is<Witness>(key)) {
        return requirementName(forms.program.requirement(key).name);
    }
    const open = key.requirement;
    return is<OverloadKey>(open)
        ? operationName(forms.program.name(open.member), key.need.position)
        : requirementName(forms.program.name(open.member));
}

function memberResult(
    tree: mut<Tree>,
    forms: Forms,
    signature: CallSignature,
    open: OverloadKey | RequirementKey | null,
): Type | null {
    const bare = contentType(tree, forms, signature.result, signature.content, false);
    if (bare === null) {
        return null;
    }
    let value = bare;
    if (is<OverloadKey>(open)) {
        const axis = overloadSelector(forms.program, open, null);
        if (axis !== null) {
            value = wrapped(tree, bare, selectorType(axis));
        }
    } else if (is<RequirementKey>(open)) {
        const source = forms.program.types.resultType(open.signature);
        if (forms.program.types.open(source)) {
            const actual = contractType(tree, forms, open.contract, source, signature.result);
            value = wrapped(tree, bare, actual);
        }
    }
    return value;
}

function method(
    tree: mut<Tree>,
    forms: Forms,
    signature: CallSignature,
    id: InstanceId | null,
    key: Id<Requirement> | Witness,
): TraitMethod | null {
    // Provided functions take the concrete receiver as their first ordinary input.
    if (signature.inputs.count === 0) {
        return null;
    }
    const receiver = forms.program.input(forms.program.at(signature.inputs, 0));
    const open = is<Witness>(key) ? key.requirement : null;
    const associated = is<OverloadKey>(open);
    const offset: uint32 = associated ? 0 : 1;
    const access = associated
        ? "static"
        : receiver.content.owned()
          ? "owned"
          : receiver.content.mutable()
            ? "mut"
            : "read";
    let lending = signatureLending(forms.program, forms.layout, signature);
    const own = lending.input(0);
    if (!associated && (own.content === null || own.content !== 0)) {
        // The trait has no name for what is inside of its receiver.
        lending.merge();
    }
    let inputs = new IdList<Type>();
    for (let i: uint32 = offset; i < signature.inputs.count; i += 1) {
        const input = forms.program.input(forms.program.at(signature.inputs, i));
        const planned = is<Witness>(key) ? forms.layout.inputMode(key.target, i) : null;
        const type = contentType(tree, forms, input.type, planned ?? input.content, false);
        if (type === null) {
            return null;
        }
        let applied = type;
        if (is<OverloadKey>(open)) {
            const axis = overloadSelector(forms.program, open, i);
            if (axis !== null) {
                const receiverType =
                    id === null
                        ? selectorType(axis)
                        : axis === 0 &&
                            readSelector(forms.program, open) &&
                            forms.program.types.kind(input.type).same(kindString)
                          ? new Type("str", null, null, null)
                          : valueType(tree, forms, input.type);
                if (receiverType === null) {
                    return null;
                }
                applied = input.content.owned()
                    ? receiverType
                    : new Type(input.content.mutable() ? "&mut" : "&", tree.types.add(receiverType), null, null);
            }
        } else if (open !== null) {
            const read = memberRead(forms.program, open, i - 1);
            if (read !== null) {
                if (id === null) {
                    applied = new Type("&", tree.types.add(parameter(read)), null, null);
                } else if (!forms.layout.pointer(input.type, planned ?? input.content)) {
                    applied = new Type("&", tree.types.add(type), null, null);
                }
            } else if (id === null) {
                const source = forms.program.types.parameterType(open.signature, i - 1);
                if (forms.program.types.open(source)) {
                    const actual = contractType(tree, forms, open.contract, source, input.type);
                    applied = wrapped(tree, type, actual);
                }
            }
        }
        const lent = lentType(tree, applied, lending, lending.input(i));
        inputs.append(tree.types.add(lent));
    }
    let plain: boolean;
    let receives: boolean;
    if (is<Witness>(key)) {
        const contract: borrow<Contract | null> = forms.layout.families.requirements.range(key.need).contract;
        if (contract === null) {
            return null;
        }
        plain = contract.fails === effectNever;
        receives = contractExecutor(forms.layout.selection, contract);
    } else {
        plain = forms.layout.plainMethod(forms.program, key);
        receives = forms.layout.requirementExecutor(key);
    }
    const name = memberName(forms, key);
    const context = receives && is<Witness>(key) ? concat("Context", decimal(key.need.position)) : null;
    if (context !== null) {
        const projection = concat("Self::", concat(context, "<'_>"));
        inputs.append(tree.types.add(new Type(projection, null, null, null)));
    } else if (receives) {
        const executor = executorReference(tree, forms.layout.executorPath());
        if (executor === null) {
            return null;
        }
        inputs.append(tree.types.add(executor));
    }
    const value = memberResult(tree, forms, signature, id === null ? open : null);
    if (value === null) {
        return null;
    }
    const lends = forms.program.types.binding(signature.origins).count() !== 0;
    const result = lends ? lentType(tree, value, lending, lending.result()) : value;
    const run = tree.types.run(inputs);
    let item = new TraitMethod(null, run, result, access, plain);
    item.name = name;
    item.context = context;
    item.executor = receives ? forms.layout.executorPath() : null;
    item.borrowsSelf = own.bound();
    return id === null ? item : providerMethod(tree, forms, id, is<Witness>(key), item);
}

function providerMethod(
    tree: mut<Tree>,
    forms: Forms,
    id: InstanceId,
    witness: boolean,
    header: TraitMethod,
): TraitMethod | null {
    const routine = forms.layout.routines.at(id);
    const path = witness && routine.owner !== null ? concat("Self::", routine.name) : routinePath(routine);
    const body = forms.layout.selection.facts.bodies.instance(id);
    const projection = header.context === null ? null : contexts(tree, forms, id, true);
    const forwards = projection !== null || bodyExecutor(forms.layout.selection, body);
    const driver = header.executor;
    if (forwards && driver === null) {
        return null;
    }
    const ignored: uint32 = driver !== null && !forwards ? 1 : 0;
    const call = new TraitCall(
        path,
        invocationEffect(forms, forms.layout.selection.body(body, new Host())),
        false,
        header.inputs.count - ignored,
    );
    let item = new TraitMethod(call, header.inputs, header.result, header.receiver, header.plain);
    item.name = header.name;
    item.borrowsSelf = header.borrowsSelf;
    if (header.context !== null && driver !== null) {
        item.context = header.context;
        item.executor = driver;
        item.projection = projection ?? new Type(forwards ? concat("&'ctx ", driver) : "()", null, null, null);
    }
    return item;
}

// Requirements declare the trait. Deliveries supply only concrete implementations.
export function trait(
    tree: mut<Tree>,
    forms: Forms,
    id: TypeId,
    deliveries: IdList<DeliveryKey>,
    modules: mut<OutputModules>,
): boolean {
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
    const walk = forms.layout.stepGroup(id) !== null;
    let finish = new TraitEnd(false, plan.throws(id), walk, false, forms.layout.releaseExecutor(id));
    finish.group = forms.layout.stepGroup(id);
    let declaration = new Trait(forms.layout.structs.name(id), null, declared, finish);
    declaration.lifetime = forms.layout.lifetime(id);
    declaration.send = forms.program.threadQualified(id, sendable);
    declaration.sync = forms.program.threadQualified(id, shareable);
    let parents = new IdList<string>();
    const views: borrow<PairIndex> = forms.layout.environments.views;
    for (let i: uint32 = 0; i < views.count(); i += 1) {
        if (views.rightAt(i) !== id.position || views.valueAt(i) === 0) {
            continue;
        }
        parents.append(tree.parents.add(forms.layout.structs.path(new Id<TypeRow>(views.leftAt(i)))));
    }
    declaration.parents = tree.parents.run(parents);
    place(tree, forms, modules, id, declaration);
    let implemented = new PairIndex();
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
            place(tree, forms, modules, id, new SliceView(declaration, type));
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
        const targetGroup = forms.layout.stepGroup(row.concrete);
        const group = forms.layout.stepGroup(id);
        let end = new TraitEnd(
            !slice && plan.has(row.concrete),
            plan.throws(row.concrete),
            walk,
            walk && targetGroup !== null && group !== null && targetGroup === group,
            finish.executor,
        );
        end.group = finish.group;
        end.forwards = forms.layout.releaseExecutor(row.concrete) !== null;
        if (end.forwards && end.executor === null) {
            return false;
        }
        place(tree, forms, modules, id, new Trait(forms.layout.structs.name(id), type, run, end));
    }
    return true;
}

function place(tree: mut<Tree>, forms: Forms, modules: mut<OutputModules>, id: TypeId, row: Trait | SliceView): void {
    const home = definitionHome(forms.program, forms.layout.selection, forms.layout.families, id);
    if (home === null) {
        tree.items.add(row);
    } else {
        modules.declare(home, row);
    }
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
    const path = concat(
        forms.layout.structs.path(source),
        concat("::", requirementName(forms.program.requirement(key).name)),
    );
    const call = new TraitCall(path, !plain, true, count);
    let forwarded = new TraitMethod(call, method.inputs, method.result, method.receiver, method.plain);
    forwarded.name = method.name;
    forwarded.borrowsSelf = method.borrowsSelf;
    return forwarded;
}

function staticTrait(tree: mut<Tree>, forms: Forms, first: uint32, instance: uint32 | null): boolean {
    const row = rowAt(forms.layout.families.bounds.witnesses, first);
    const head = row.requirement;
    const count = row.parameters(forms.program);
    const name = rowAt(forms.layout.structs.contracts, first);
    const concrete = instance === null ? null : rowAt(forms.layout.families.bounds.witnesses, instance);
    const width: uint32 =
        concrete === null || concrete.family === null
            ? 0
            : forms.layout.families.width(forms.program, concrete.receiver);
    let bounds = new IdList<Type>();
    let methods = new IdList<TraitMethod>();
    let seen = new PairIndex();
    for (let i: uint32 = first; i < rowCount(forms.layout.families.bounds.witnesses); i += 1) {
        if (
            forms.layout.families.bounds.group(i) !== first ||
            (instance !== null && !forms.layout.families.bounds.same(instance, i))
        ) {
            continue;
        }
        const witness = rowAt(forms.layout.families.bounds.witnesses, i);
        if (seen.insert(witness.need.position, 0, 1) !== null) {
            continue;
        }
        const selected = forms.program.instance(witness.target);
        if (width !== 0) {
            traitBounds(tree, forms, forms.layout.families.groups().instance(witness.target), 0, bounds);
        }
        const item = method(tree, forms, selected.signature, instance === null ? null : witness.target, witness);
        if (item === null) {
            return false;
        }
        const at = tree.methods.add(item);
        methods.append(at);
        const key = witness.requirement;
        if (instance !== null) {
            const offset: uint32 = is<OverloadKey>(key) ? 0 : 1;
            for (let j: uint32 = offset; j < selected.signature.inputs.count; j += 1) {
                const input = forms.program.input(forms.program.at(selected.signature.inputs, j));
                const mode = forms.layout.inputMode(witness.target, j) ?? input.content;
                const read = is<OverloadKey>(key)
                    ? overloadSelector(forms.program, key, j)
                    : memberRead(forms.program, key, j - offset);
                if (input.content.read() && read !== null && !forms.layout.pointer(input.type, mode)) {
                    tree.methodCopies.insert(at.position, j - offset, 1);
                }
            }
        }
    }
    const run = tree.methods.run(methods);
    if (instance === null) {
        let declaration = new Trait(name, null, run, null);
        if (is<RequirementKey>(head)) {
            declaration.parameters = structParameters(tree, forms, head.contract, count);
        } else if (count !== 0) {
            let slots = new IdList<Type>();
            for (let j: uint32 = 0; j < count; j += 1) {
                slots.append(tree.types.add(parameter(j)));
            }
            declaration.parameters = tree.types.run(slots);
        }
        tree.items.add(declaration);
        return true;
    }
    const implementation = rowAt(forms.layout.families.bounds.witnesses, instance);
    const target =
        is<OverloadKey>(head) &&
        readSelector(forms.program, head) &&
        forms.program.types.kind(implementation.receiver).same(kindString)
            ? new Type("str", null, null, null)
            : valueType(tree, forms, implementation.receiver);
    if (target === null) {
        return false;
    }
    let subject = target;
    const binders = structParameters(tree, forms, implementation.receiver, width);
    if (binders !== null) {
        subject.actuals = binders;
    }
    let result = new Trait(name, subject, run, null);
    result.binders = binders;
    if (bounds.count() !== 0) {
        result.predicates = tree.types.run(bounds);
    }
    if (count !== 0) {
        let args = new IdList<Type>();
        for (let j: uint32 = 0; j < count; j += 1) {
            const term = rowAt(forms.layout.families.bounds.arguments, implementation.first + j);
            const slice =
                is<RequirementKey>(head) &&
                forms.program.types.kind(term.type).same(kindString) &&
                contractRead(forms.program, head.contract, j);
            const type = slice ? new Type("str", null, null, null) : predicateArgument(tree, forms, term);
            args.append(tree.types.add(type));
        }
        result.parameters = tree.types.run(args);
    }
    tree.items.add(result);
    return true;
}

function readForms(tree: mut<Tree>, forms: Forms): boolean {
    const owners: borrow<PairIndex> = forms.layout.families.bounds.readOwners;
    if (owners.count() === 0) {
        return true;
    }
    const name = forms.layout.structs.readForm;
    const empty = tree.methods.run(new IdList<TraitMethod>());
    let trait = new Trait(name, null, empty, null);
    let parents = new IdList<string>();
    parents.append(tree.parents.add("std::borrow::Borrow<Self::View>"));
    trait.parents = tree.parents.run(parents);
    trait.readView = new Type("?Sized", null, null, null);
    tree.items.add(trait);

    for (let i: uint32 = 0; i < owners.count(); i += 1) {
        const owner = new Id<TypeRow>(owners.leftAt(i));
        const storage = valueType(tree, forms, owner);
        if (storage === null) {
            return false;
        }

        let instance = new Trait(name, storage, empty, null);
        instance.readView = forms.program.types.kind(owner).same(kindString)
            ? new Type("str", null, null, null)
            : storage;
        tree.items.add(instance);
    }
    return true;
}

export function staticTraits(tree: mut<Tree>, forms: Forms): boolean {
    familyTraits(tree, forms);
    joinTraits(tree, forms);
    questionTraits(tree, forms);
    if (!readForms(tree, forms) || !evaluationTraits(tree, forms)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(forms.layout.families.bounds.witnesses); i += 1) {
        const first = forms.layout.families.bounds.group(i);
        if (i === first && !staticTrait(tree, forms, first, null)) {
            return false;
        }
        let emitted = false;
        for (let j: uint32 = first; j < i; j += 1) {
            if (forms.layout.families.bounds.group(j) === first && forms.layout.families.bounds.same(j, i)) {
                emitted = true;
                break;
            }
        }
        if (!emitted && !staticTrait(tree, forms, first, i)) {
            return false;
        }
    }
    return true;
}
