import { IdList } from "@base/identity/list";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import { BoundEntry, ClassType, type TypeId } from "@types/rows/type-rows";
import { concat } from "../../platform/format.js";
import { Trait, type TraitMethod } from "../../tree/item.js";
import type { Run } from "../../tree/run.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import { parameter, type Forms, constructorWitness } from "./typing.js";

export function familyBound(forms: Forms, actual: TypeId, prior: string | null): string | null {
    if (forms.layout.families.constructors.marker(actual) === null) {
        return prior;
    }
    const count = forms.program.types.constructorInfo(actual).entries.count;
    const domain = forms.layout.families.constructors.domain(count);
    const path = concat("crate::tsonic_types::", rowAt(forms.layout.structs.constructors, domain));
    return prior === null ? path : concat(prior, concat(" + ", path));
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
        const key = constructorWitness(tree, id, captures);
        let instance = new Trait(name, key, methods, null);
        if (captures.count() !== 0) {
            instance.binders = tree.types.run(captures);
        }
        instance.family = entries(tree, head.entries.count, 0);
        instance.image = image;
        tree.items.add(instance);
    }
}
