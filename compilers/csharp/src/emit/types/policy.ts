import { Cleanup } from "@core/storage/layout";
import { type TypeRow } from "@types/rows/type-rows";
// The policies of the closed types that a parameter compares or gives to a chosen function.
import { Id } from "@base/identity/id";
import type { InstanceKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host } from "@program/targets/control/bodies";
import { type Generics, type GenericForm } from "../../layout/generic/classes.js";
import type { Layout } from "../../layout/layout.js";
import type { Routines } from "../../layout/generic/routines.js";
import { NativeParameter, Scopes, Written } from "../../layout/scopes.js";
import { armType, itemType, slotName, storagePolicy, aggregateType } from "../../layout/typing.js";
import { Choice, ChoiceInput, ChoiceTarget, ItemPolicy, HookPolicy } from "../../tree/choice.js";
import { appliedMember, closedMember, openMember } from "./member.js";
import { replace } from "lang:storage";
import { classSubject } from "@program/targets/parameters/subject";
import type { AppliedAnswer } from "../../layout/generic/applied.js";
import { formConstraints } from "../../layout/generic/bounds.js";
import type { Policies } from "../../layout/generic/policies.js";
import type { Tree } from "../../tree/tree.js";

export function itemPolicies(program: Program, layout: mut<Layout>, tree: mut<Tree>): void {
    const generics: borrow<Generics> = layout.shapes.table.generics;
    const members: borrow<uint32[]> = generics.policies.members;
    for (const member of members) {
        if (member !== 0) {
            const sample = layout.shapes.table.routines.sample(member);
            let row =
                sample === null
                    ? choice(layout, member - 1, generics.member(member))
                    : answer(layout, sample.position, generics.member(member));
            row.stored = layout.keptReceivers.contains(member);
            row.signature = openMember(layout, member);
            tree.choices.push(move(row));
        }
    }
    for (const type of layout.structs) {
        const form: borrow<GenericForm | null> = generics.form(type);
        if (form === null || form.hook.isEmpty()) {
            continue;
        }
        const cleanup = program.cleanup(type);
        const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
        if (hook !== null) {
            const number = layout.shapes.selected.facts.bodies.instance(hook);
            const method = layout.shapes.selected.facts.index.body(number) ? number : null;
            const name = "Hook" + layout.shapes.table.endNames[type.position];
            tree.hooks.push(new HookPolicy(name, aggregateType(layout.shapes, type), method, layout.executor));
        }
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const extra = generics.policies.extra(i);
        if (extra.len() === 0) {
            continue;
        }
        const item = itemType(layout.shapes, null, new Written(null, new Id<TypeRow>(i), 0));
        const storage = item.policy;
        if (storage !== null) {
            layout.policies.insert(storage);
        }
        const name = layout.shapes.table.endNames[i];
        let row = new ItemPolicy(name, item, storagePolicy(layout.shapes, item));
        row.called = item.called || layout.shapes.selected.facts.needsExecutorRelease(new Id<TypeRow>(i));
        for (const member of extra) {
            if (member === 0) {
                row.equal = true;
            } else {
                const sample = layout.shapes.table.routines.sample(member);
                const method =
                    sample === null
                        ? selectedMethod(program, layout, member - 1, i)
                        : layout.shapes.table.routines.answer(new Id<TypeRow>(i), member);
                const signature = closedMember(layout, member, i, slotName(row.type), method);
                row.targets.push(new ChoiceTarget(place(members, member), method, move(signature)));
            }
        }
        tree.items.push(move(row));
    }
    for (let i: uint32 = 0; i < generics.count(); i += 1) {
        const name = layout.shapes.table.formNames.get(i);
        if (name !== null) {
            tree.items.push(classPolicy(program, layout, generics.at(i), name));
        }
    }
}

// struct ItemsUnion<Q, QItems> : Items<Union<Q, QItems>>, MergeItems<Union<Q, QItems>, Region> where QItems : struct, Items<Q>
function classPolicy(program: Program, layout: mut<Layout>, form: GenericForm, name: string): ItemPolicy {
    const routines: borrow<Routines> = layout.shapes.table.routines;
    const policies: borrow<Policies> = layout.shapes.table.generics.policies;
    const key = program.types.nominalOwner(form.type).position;
    let scopes = new Scopes();
    let names: NativeParameter[] = [];
    for (const row of form.names) {
        names.push(row);
    }
    scopes.open(classSubject(program, form.type), move(names));
    let result: ItemPolicy | null = null;
    for (const member of policies.shared(key)) {
        const answer: borrow<AppliedAnswer> = routines.policies().answer(key, routines.answering(member));
        const method = routines.first(answer.method.position);
        const body = layout.shapes.selected.body(method, new Host());
        const receiver = body.signature.receiver;
        if (receiver === null) {
            throw new Error("A function of an interface without a receiver");
        }
        const written = body.binding(receiver);
        const item = itemType(layout.shapes, scopes, new Written(written.declared, written.type, 0));
        let row: ItemPolicy = replace(result, null) ?? new ItemPolicy(name, item, storagePolicy(layout.shapes, item));
        row.called = form.called;
        const signature = appliedMember(layout, member, form, slotName(item), answer);
        row.targets.push(new ChoiceTarget(place(policies.members, member), method, move(signature)));
        result = move(row);
    }
    let row = replace(result, null);
    if (row === null) {
        throw new Error("A policy of a class without a member");
    }
    row.parameters = form.list();
    row.constraints = formConstraints(layout.shapes, form);
    return move(row);
}

// interface StepItems<T> { static abstract int Next(ref T value, int n); }
function answer(layout: Layout, sample: uint32, name: string): Choice {
    const body = layout.shapes.selected.body(sample, new Host());
    const receiver = body.signature.receiver;
    if (receiver === null) {
        throw new Error("A function of an interface without a receiver");
    }
    let result = new Choice(name, armType(layout.shapes, body.signature.result.type), []);
    result.sample = sample;
    result.receiver = body.binding(receiver).mode.mutable() ? "ref " : "in ";
    return move(result);
}

function choice(layout: Layout, first: uint32, name: string): Choice {
    const body = layout.shapes.selected.body(first, new Host());
    let inputs: ChoiceInput[] = [];
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const input = body.binding(rowAt(body.signature.parameters, i));
        inputs.push(new ChoiceInput(input.name ?? `value${i + 1}`, "in "));
    }
    return new Choice(name, armType(layout.shapes, body.signature.result.type), move(inputs));
}

// The number of the chosen function among those of the program. The equality has none.
function place(members: uint32[], member: uint32): uint32 {
    let at: uint32 = 0;
    for (const row of members) {
        if (row === member) {
            return at;
        }
        if (row !== 0) {
            at += 1;
        }
    }
    throw new Error("Missing a chosen function");
}

function selectedMethod(program: Program, layout: Layout, first: uint32, type: uint32): uint32 | null {
    const routines: borrow<Routines> = layout.shapes.table.routines;
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        const chosen = layout.shapes.selected.facts.index.body(i) ? routines.chosen(id) : null;
        if (
            chosen !== null &&
            chosen.position === first &&
            program.at(program.instance(id).application.actuals, 0).position === type
        ) {
            return routines.first(i);
        }
    }
    return null;
}
