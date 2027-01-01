import type { OutputStructs } from "../../selection/structs.js";
import type { TypeEnd } from "../../tree/item.js";
import { PairIndex } from "@base/identity/pair-index";
import { Cleanup } from "@core/storage/layout";
import { IdList } from "@base/identity/list";
import { is, move, type borrow, type mut, type uint32 } from "@platform/core";
import { kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Families } from "../../layout/definitions.js";
import { concat } from "../../platform/format.js";
import type { Tree } from "../../tree/tree.js";
import type { Run } from "../../tree/run.js";
import { Type } from "../../tree/type.js";
import type { Forms } from "./typing.js";
import { argument, parameter, endBound, endOfParameter, witnessSlot, witnessedTrait } from "./generic.js";

export function releaseArguments(tree: mut<Tree>, forms: Forms, owner: TypeId): Run<Type> | null {
    const families: borrow<Families> = forms.layout.families;
    const count = families.width(forms.program, owner);
    const declared = families.arity(forms.program, owner);
    let partial = count !== declared;
    for (let i: uint32 = 0; i < count; i += 1) {
        if (families.fixedRelease(forms.program, owner, i)) {
            partial = true;
            break;
        }
    }
    if (!partial) {
        return null;
    }
    let actuals = new IdList<Type>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const actual =
            i >= declared || families.fixedRelease(forms.program, owner, i)
                ? argument(tree, forms, null, null, families.storageArgument(forms.program, owner, i))
                : parameter(i);
        actuals.append(tree.types.add(actual));
    }
    return tree.types.run(actuals);
}

// layout, 0 means some argument of this layout carries a witness.
// layout, i + 1 identifies the particular position. The closure is over
// selected applications only, including a map stored by another map.
export class EndApplications {
    private readonly links: PairIndex;

    constructor(forms: Forms, structs: OutputStructs) {
        const families: borrow<Families> = forms.layout.families;
        const foreign: borrow<PairIndex> = families.bounds.foreign;
        let links = new PairIndex();
        let changed = foreign.count() !== 0;
        while (changed) {
            const before = links.count();
            for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
                const type = structs.types.at(i);
                if (!families.applied(type)) {
                    continue;
                }
                const owner = families.groups.layout(type);
                const width = families.arity(forms.program, owner);
                for (let j: uint32 = 0; j < width; j += 1) {
                    if (links.lookup(owner.position, j + 1) !== null) {
                        continue;
                    }
                    const value = families.argument(forms.program, owner, type, j);
                    const child = families.groups.layout(value);
                    if (
                        foreign.lookup(value.position, 1) !== null ||
                        foreign.lookup(value.position, 2) !== null ||
                        links.lookup(child.position, 0) !== null
                    ) {
                        links.insert(owner.position, j + 1, 1);
                        links.insert(owner.position, 0, 1);
                    }
                }
            }
            changed = links.count() !== before;
        }
        this.links = move(links);
    }

    apply(tree: mut<Tree>, forms: Forms, owner: TypeId, end: mut<TypeEnd>): void {
        let slots = new EndSlots();
        bindParameters(tree, forms, owner, this.links, slots);
        end.releaseArguments = releaseArguments(tree, forms, owner);
        if (slots.parameters.count() !== 0) {
            end.predicates = bindFields(tree, forms, owner, this.links, slots);
            end.releaseParameters = tree.types.run(slots.parameters);
            if (slots.witnesses !== "") {
                end.witness = concat("(", concat(slots.witnesses, ")"));
            }
        }
    }
}

// Keep a witness binder and its occurrence on the trait inseparable.
class EndSlots {
    parameters: IdList<Type>;
    witnesses: string;
    constructor() {
        this.parameters = new IdList<Type>();
        this.witnesses = "";
    }
    bind(this: mut<EndSlots>, tree: mut<Tree>, position: uint32, action: uint32): string {
        const word = witnessSlot(position, action);
        this.parameters.append(tree.types.add(new Type(word, null, null, null)));
        this.witnesses = concat(this.witnesses, concat(word, ","));
        return word;
    }
}

function bindFields(
    tree: mut<Tree>,
    forms: Forms,
    owner: TypeId,
    links: PairIndex,
    slots: mut<EndSlots>,
): Run<Type> | null {
    const fields = forms.program.fieldsOf(owner);
    if (fields === null || forms.layout.nativeEnd(owner)) {
        return null;
    }
    const families: borrow<Families> = forms.layout.families;
    const offset = families.arity(forms.program, owner);
    let predicates = new IdList<Type>();
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        if (!families.nestedEnd(forms.program, owner, i)) {
            continue;
        }
        const field = forms.program.field(forms.program.at(fields, i));
        const name = endBound(forms.layout, field.type, true);
        if (name !== null) {
            let subject = argument(tree, forms, owner, field.declared, field.type);
            const child = families.groups.layout(field.type);
            const open =
                links.lookup(child.position, 0) !== null &&
                forms.layout.releaseExecutor(field.type) === null &&
                forms.layout.releaseExecutor(owner) === null &&
                forms.layout.stepGroup(owner) === null;
            const bound = open ? witnessedTrait(name, slots.bind(tree, offset + i, 0)) : name;
            let bounds = new IdList<Type>();
            bounds.append(tree.types.add(new Type(bound, null, null, null)));
            subject.declared = 0;
            subject.bounds = tree.types.run(bounds);
            predicates.append(tree.types.add(subject));
        }
    }
    return predicates.count() === 0 ? null : tree.types.run(predicates);
}

function bindParameters(tree: mut<Tree>, forms: Forms, owner: TypeId, links: PairIndex, slots: mut<EndSlots>): void {
    const families: borrow<Families> = forms.layout.families;
    const count = families.arity(forms.program, owner);
    const cleanup = forms.program.cleanup(owner);
    const hook = is<Cleanup>(cleanup) && !forms.layout.nativeEnd(owner) ? cleanup.hook : null;
    const layout = families.groups.layout(owner);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (families.fixedRelease(forms.program, owner, i)) {
            continue;
        }
        let slot = parameter(i);
        const ordered = families.orderedStorage(forms.program, owner, i);
        const called = hook === null ? null : endOfParameter(forms.program, forms.layout, hook, i, true);
        if (called !== null && hook !== null) {
            slot.requirement = called;
            const first = families.groups.routine(hook);
            for (let action: uint32 = 1; action <= 2; action += 1) {
                if (families.bounds.witnessed(first, i, action)) {
                    slots.bind(tree, i, action);
                }
            }
        } else if (ordered || forms.program.types.kind(owner).same(kindUnion)) {
            const value = families.argument(forms.program, owner, owner, i);
            const name = endBound(forms.layout, value, ordered);
            const open =
                links.lookup(layout.position, i + 1) !== null &&
                forms.layout.releaseExecutor(value) === null &&
                forms.layout.releaseExecutor(owner) === null &&
                !forms.layout.nativeEnd(owner) &&
                forms.layout.stepGroup(owner) === null;
            slot.requirement = name !== null && open ? witnessedTrait(name, slots.bind(tree, i, 0)) : name;
        }
        slots.parameters.append(tree.types.add(slot));
    }
}

export function releaseParameters(tree: mut<Tree>, forms: Forms, owner: TypeId): Run<Type> | null {
    let slots = new EndSlots();
    bindParameters(tree, forms, owner, new PairIndex(), slots);
    return slots.parameters.count() === 0 ? null : tree.types.run(slots.parameters);
}
