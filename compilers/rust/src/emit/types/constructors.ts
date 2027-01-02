import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import { routineSubject } from "@program/targets/parameters/subject";
import { Application, BoundEntry, ClassType, type TypeId, Variable } from "@types/rows/type-rows";
import { concat } from "../../platform/format.js";
import { Trait, type TraitMethod } from "../../tree/item.js";
import type { Run } from "../../tree/run.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import { argument, parameter } from "./generic.js";
import type { Forms } from "./typing.js";

function marker(tree: mut<Tree>, id: TypeId): Type {
    const unit = tree.types.add(new Type("()", null, null, null));
    return new Type("", unit, id.position + 1, null);
}

function witness(tree: mut<Tree>, id: TypeId, captures: IdList<Type>): Type {
    const key = marker(tree, id);
    if (captures.count() === 0) {
        return key;
    }
    let tuple = new Type("tuple", null, null, null);
    let actuals = new IdList<Type>();
    actuals.append(tree.types.add(key));
    for (let i: uint32 = 0; i < captures.count(); i += 1) {
        actuals.append(captures.at(i));
    }
    tuple.actuals = tree.types.run(actuals);
    return tuple;
}

// Use the very same marker and capture order in a call, a class argument
// and the corresponding implementation of the type constructor.
export function constructorType(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | null,
    open: TypeId | null,
    id: TypeId,
): Type {
    const head = forms.layout.families.constructors.marker(id);
    if (head === null) {
        return marker(tree, id);
    }
    const template = forms.program.types.constructorInfo(id).template;
    const source = open === null ? null : forms.program.types.constructorInfo(open).template;
    let captures = new IdList<Type>();
    for (let i: uint32 = 0; i < forms.program.types.argumentCount(template); i += 1) {
        const actual = forms.program.types.argument(template, i);
        if (!is<BoundEntry>(forms.program.types.at(actual).shape)) {
            const written = source === null ? null : forms.program.types.argument(source, i);
            const type = argument(tree, forms, scope, written, actual);
            captures.append(tree.types.add(type));
        }
    }
    return witness(tree, head, captures);
}

export function familyBound(forms: Forms, actual: TypeId, prior: string | null): string | null {
    if (forms.layout.families.constructors.marker(actual) === null) {
        return prior;
    }
    const count = forms.program.types.constructorInfo(actual).entries.count;
    const domain = forms.layout.families.constructors.domain(count);
    const path = concat("crate::tsonic_types::", rowAt(forms.layout.structs.constructors, domain));
    return prior === null ? path : concat(prior, concat(" + ", path));
}

export function projection(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | null,
    application: Application,
    id: TypeId,
): Type | null {
    const head = forms.program.types.at(application.head).shape;
    if (!is<Variable>(head)) {
        return null;
    }
    const slot = is<Id<InstanceKey>>(scope)
        ? forms.layout.families.binder(forms.program, scope, application.head)
        : head.position;
    if (slot === null) {
        return null;
    }
    const actual =
        scope === null
            ? forms.layout.families.constructors.field(forms.program, head)
            : is<Id<InstanceKey>>(scope)
              ? routineSubject(forms.program, forms.layout.selection, scope).actual(forms.program, slot)
              : forms.layout.families.storageArgument(forms.program, scope, slot);
    if (actual === null || forms.layout.families.constructors.marker(actual) === null) {
        return null;
    }
    const template = forms.program.types.constructorInfo(actual).template;
    let items = new IdList<Type>();
    for (let i: uint32 = 0; i < application.actuals.count; i += 1) {
        const open = forms.program.types.argument(application.actuals, i);
        let closed = open;
        for (let j: uint32 = 0; j < forms.program.types.argumentCount(template); j += 1) {
            const field = forms.program.types.argument(template, j);
            const entry = forms.program.types.at(field).shape;
            if (is<BoundEntry>(entry) && entry.position === i) {
                closed = forms.program.types.argument(id, j);
                break;
            }
        }
        const item = argument(tree, forms, scope, open, closed);
        items.append(tree.types.add(item));
    }
    let projected = new Type(concat(parameter(slot).name, "::Of"), null, null, null);
    projected.actuals = tree.types.run(items);
    return projected;
}

function entries(tree: mut<Tree>, count: uint32, offset: uint32): Run<Type> {
    let slots = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        slots.append(tree.types.add(parameter(offset + i)));
    }
    return tree.types.run(slots);
}

export function familyTraits(tree: mut<Tree>, forms: Forms): void {
    let empty = new IdList<TraitMethod>();
    const methods = tree.methods.run(empty);
    for (let i: uint32 = 0; i < forms.layout.families.constructors.arities().count(); i += 1) {
        const name = rowAt(forms.layout.structs.constructors, i);
        const type = forms.layout.families.constructors.arities().at(i);
        const head = forms.program.types.constructorInfo(type);
        let declaration = new Trait(name, null, methods, null);
        declaration.family = entries(tree, head.entries.count, 0);
        tree.items.add(declaration);
    }
    for (let i: uint32 = 0; i < forms.layout.families.constructors.heads().count(); i += 1) {
        const id = forms.layout.families.constructors.heads().at(i);
        const head = forms.program.types.constructorInfo(id);
        const output = forms.program.types.at(head.template).shape;
        if (!is<ClassType>(output)) {
            throw new Error("Missing class in constructor projection");
        }
        const owner = forms.layout.families.constructors.owner(output);
        if (owner === null) {
            throw new Error("Missing declaration of an applied constructor");
        }
        const domain = forms.layout.families.constructors.domain(head.entries.count);
        const name = rowAt(forms.layout.structs.constructors, domain);
        const path = forms.layout.structs.path(owner);
        tree.usage.name(path);
        let image = new Type(path, null, null, null);
        let argumentsList = new IdList<Type>();
        let captures = new IdList<Type>();
        for (let j: uint32 = 0; j < output.actuals.count; j += 1) {
            const term = forms.program.types.argument(output.actuals, j);
            const shape = forms.program.types.at(term).shape;
            if (is<BoundEntry>(shape)) {
                argumentsList.append(tree.types.add(parameter(shape.position)));
            } else {
                const binder = tree.types.add(parameter(head.entries.count + captures.count()));
                captures.append(binder);
                argumentsList.append(binder);
            }
        }
        if (argumentsList.count() !== 0) {
            image.actuals = tree.types.run(argumentsList);
        }
        const key = witness(tree, id, captures);
        let instance = new Trait(name, key, methods, null);
        if (captures.count() !== 0) {
            instance.binders = tree.types.run(captures);
        }
        instance.family = entries(tree, head.entries.count, 0);
        instance.image = image;
        tree.items.add(instance);
    }
}
