import { concat } from "../../platform/format.js";
import type { TypeEnd } from "../../tree/item.js";
import { PairIndex } from "@base/identity/pair-index";
import { Cleanup } from "@core/storage/layout";
import { IdList } from "@base/identity/list";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import { kindNominal, kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { endLink } from "../../layout/ends.js";
import type { Families } from "../../layout/definitions.js";
import type { Tree } from "../../tree/tree.js";
import type { Run } from "../../tree/run.js";
import { Type } from "../../tree/type.js";
import { type Forms, argument, parameter, readParameter, ReleaseScope } from "./typing.js";
import { familyBound } from "./constructors.js";
import { endBound, endOfParameter, releaseRoute } from "./generic.js";

export function releaseArguments(tree: mut<Tree>, forms: Forms, owner: TypeId): Run<Type> | null {
    const families: borrow<Families> = forms.layout.families;
    const count = families.width(forms.program, owner);
    const declared = families.arity(forms.program, owner);
    let partial = count !== declared;
    for (let i: uint32 = 0; i < count; i += 1) {
        if (i < declared && families.fixedRelease(forms.program, owner, i)) {
            partial = true;
            break;
        }
    }
    if (!partial) {
        return null;
    }
    let actuals = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const read = families.readOwner(owner, i);
        const actual =
            read !== null
                ? readParameter(read)
                : i >= declared || families.fixedRelease(forms.program, owner, i)
                  ? argument(tree, forms, null, null, families.storageArgument(forms.program, owner, i))
                  : parameter(i);
        actuals.append(tree.types.add(actual));
    }
    return tree.types.run(actuals);
}

export function applyEnd(tree: mut<Tree>, forms: Forms, owner: TypeId, end: mut<TypeEnd>): void {
    const links: borrow<PairIndex> = forms.layout.families.bounds.links;
    end.releaseParameters = bindParameters(tree, forms, owner, links);
    end.releaseArguments = releaseArguments(tree, forms, owner);
    if (end.releaseParameters !== null) {
        end.predicates = bindFields(tree, forms, owner);
    }
}

function bindFields(tree: mut<Tree>, forms: Forms, owner: TypeId): Run<Type> | null {
    const fields = forms.program.fieldsOf(owner);
    if (fields === null || forms.layout.nativeEnd(owner)) {
        return null;
    }
    const families: borrow<Families> = forms.layout.families;
    let predicates = new IdList<Type>();
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        if (!families.nestedEnd(forms.program, owner, i)) {
            continue;
        }
        const field = forms.program.field(forms.program.at(fields, i));
        const name = endBound(forms.layout, field.type, true);
        if (name !== null) {
            const scope: ReleaseScope | TypeId = forms.program.types.kind(owner).same(kindNominal)
                ? new ReleaseScope(owner)
                : owner;
            let subject = argument(tree, forms, scope, field.declared, field.type);
            let bounds = new IdList<Type>();
            bounds.append(tree.types.add(new Type(name, null, null, null)));
            subject.declared = 0;
            subject.bounds = tree.types.run(bounds);
            predicates.append(tree.types.add(subject));
        }
    }
    return predicates.count() === 0 ? null : tree.types.run(predicates);
}

function bindParameters(tree: mut<Tree>, forms: Forms, owner: TypeId, links: PairIndex): Run<Type> | null {
    let slots = new IdList<Type>();
    const families: borrow<Families> = forms.layout.families;
    const count = families.arity(forms.program, owner);
    const cleanup = forms.program.cleanup(owner);
    const hook = is<Cleanup>(cleanup) && !forms.layout.nativeEnd(owner) ? cleanup.hook : null;
    const layout = families.groups().type(owner);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (families.fixedRelease(forms.program, owner, i)) {
            continue;
        }
        let slot = parameter(i);
        const ordered = families.orderedStorage(forms.program, owner, i);
        const called = hook === null ? null : endOfParameter(forms.layout, hook, i);
        if (called !== null) {
            slot.requirement = called;
        } else if (ordered || forms.program.types.kind(owner).same(kindUnion)) {
            const value = families.argument(forms.program, owner, owner, i);
            const name = endBound(forms.layout, value, ordered);
            const open =
                endLink(links, layout, i, forms.layout.releasing.throws(value)) &&
                forms.layout.releaseExecutor(value) === null &&
                forms.layout.releaseExecutor(owner) === null &&
                !forms.layout.nativeEnd(owner) &&
                forms.layout.stepGroup(owner) === null;
            slot.requirement = name !== null && open ? releaseRoute(forms.layout, name) : name;
        }
        if (families.fieldReads.unsized(layout.position, i)) {
            slot.requirement = "?Sized";
        } else if (families.fieldReads.projects(layout.position, i)) {
            const prior = slot.requirement;
            const bound = concat("crate::tsonic_types::", forms.layout.structs.readForm);
            slot.requirement = prior === null ? bound : concat(prior, concat(" + ", bound));
        }
        if (families.projects(owner, i)) {
            slot.requirement = familyBound(forms, families.storageArgument(forms.program, owner, i), slot.requirement);
        }
        slots.append(tree.types.add(slot));
    }
    for (let i = count; i < families.width(forms.program, owner); i += 1) {
        const source = families.readOwner(owner, i);
        if (source !== null) {
            let read = readParameter(source);
            read.requirement = "?Sized";
            slots.append(tree.types.add(read));
        }
    }
    return slots.count() === 0 ? null : tree.types.run(slots);
}

export function releaseParameters(tree: mut<Tree>, forms: Forms, owner: TypeId): Run<Type> | null {
    return bindParameters(tree, forms, owner, forms.layout.families.bounds.links);
}
