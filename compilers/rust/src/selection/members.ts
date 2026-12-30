import { Id } from "@base/identity/id";
import type { Instance } from "@core/bodies/function";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { is, move, type borrow, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import { StructNames } from "../layout/class.js";
import { environmentName } from "../layout/environment.js";
import { viewName } from "../layout/view.js";
import { loanName, unionName } from "../layout/union.js";
import { AsyncSequence, ConstructorBody, type Form, Host, SequenceBody } from "@program/targets/control/bodies";
import type { Selected } from "./exports.js";
import { kindCallable, kindInterface, kindRecord, kindUnion } from "@types/domains/domains";
import type { TypeRow } from "@types/rows/type-rows";
import { findUnits } from "@platform/strings";
import { ItemNames, RoutineNames } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import { RoutineName } from "../tree/routine.js";
import type { OutputModules } from "./modules.js";

import { arrowName, closureName, functionName, RustNames } from "./names.js";

// Nominal paths also occur in the pre-selection external-site contract.
// Allocate them over the same checked namespace in both callers.
function reserveType(words: mut<RustNames>, text: string): void {
    const prelude =
        " Option Result Vec Box String Some None Ok Err Clone Copy Drop Sized Send Sync Self core std tsonic_runtime bool char str usize isize u8 u16 u32 u64 u128 i8 i16 i32 i64 i128 f32 f64 ";
    words.reserve("", text);
    if (findUnits(prelude, concat(" ", concat(text, " ")), 0) !== null) {
        words.occupy("", text);
    }
}

export function structNames(program: Program, selected: Selected | null): StructNames {
    let words = new RustNames();
    const count = program.types.count();
    let names = new StructNames(count);
    for (let i: uint32 = 0; i < program.aliases(); i += 1) {
        words.reserve("", program.alias(i).name);
    }
    for (let i: uint32 = 0; i < program.closures(); i += 1) {
        words.occupy("", environmentName(new Id<ClosureKey>(i)));
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const type = new Id<TypeRow>(i);
        const nominal = program.classLayout(type);
        if (nominal !== null) {
            reserveType(words, nominal.name);
        }
        const kind = program.types.kind(type);
        if (kind.same(kindCallable)) {
            words.occupy("", arrowName(type));
        } else if (kind.same(kindInterface)) {
            words.occupy("", viewName(type));
        } else if (kind.same(kindUnion)) {
            words.occupy("", unionName(program, type));
            words.occupy("", loanName(program, type));
        }
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const type = new Id<TypeRow>(i);
        const nominal = program.classLayout(type);
        if (nominal !== null) {
            names.add(type, words.claim("", nominal.name));
        }
    }
    if (selected === null) {
        return move(names);
    }
    // Only emitted records need an identity. Other checked records can
    // still be open or refer to declarations outside this selection.
    for (let i: uint32 = 0; i < selected.structs.types.count(); i += 1) {
        const type = selected.structs.types.at(i);
        if (!program.types.kind(type).same(kindRecord) || program.classLayout(type) !== null) {
            continue;
        }
        const alias = selected.selection.facts.names.alias(type);
        const name = alias === null ? concat("Record_", selected.selection.facts.names.code(type)) : alias.name;
        reserveType(words, name);
        names.add(type, words.claim("", name));
    }
    return move(names);
}

function owner(program: Program, instance: Instance, structs: StructNames): string | null {
    const type = instance.application.owner;
    if (type === null) {
        return null;
    }
    const layout = program.classLayout(type);
    if (layout === null || layout.form.external !== null) {
        return null;
    }
    return concat("tsonic_types::", structs.name(type));
}

function formOf(selection: Selection, id: Id<InstanceKey>): Form {
    return selection.body(selection.facts.bodies.instance(id), new Host()).form;
}

function spelling(instance: Instance, form: Form): string {
    return is<ConstructorBody>(form) ? "new" : instance.name;
}

function reserve(words: mut<RustNames>, module: string, home: string | null, name: string): void {
    if (home !== null) {
        // A value.clone() in a copy operation must still call Clone.
        if (name === "clone") {
            words.occupy(home, name);
        }
        words.reserve(home, name);
        return;
    }
    if (name === "Some" || name === "None" || name === "Ok" || name === "Err" || name === "drop") {
        words.occupy(module, name);
    }
    words.reserve(module, name);
}

export function itemNames(program: Program, output: Selected, modules: OutputModules): ItemNames {
    const selection: borrow<Selection> = output.selection;
    const structs = structNames(program, output);
    let words = new RustNames();
    let names = new RoutineNames(selection.facts.bodies.instances, program.closures());
    for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
        const row = rowAt(selection.facts.demand, i);
        const id = row.subject;
        if (row.reason !== "Code") {
            continue;
        }
        if (is<Id<ClosureKey>>(id)) {
            const module = modules.name(row.home);
            words.occupy(module, closureName(id));
            names.place(id, concat("crate::", concat(module, concat("::", closureName(id)))));
        }
        if (!is<Id<InstanceKey>>(id)) {
            continue;
        }
        const instance: borrow<Instance> = program.instance(id);
        const module = modules.name(row.home);
        const form = formOf(selection, id);
        if (is<SequenceBody | AsyncSequence>(form)) {
            words.occupy(module, concat("produce_", functionName(id)));
            words.occupy(module, concat("Walk_", functionName(id)));
        }
        reserve(words, module, owner(program, instance, structs), spelling(instance, form));
    }
    for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
        const row = rowAt(selection.facts.demand, i);
        const id = row.subject;
        if (row.reason !== "Code" || !is<Id<InstanceKey>>(id)) {
            continue;
        }
        const instance: borrow<Instance> = program.instance(id);
        const home = owner(program, instance, structs);
        const module = modules.name(row.home);
        const name = words.claim(home === null ? module : home, spelling(instance, formOf(selection, id)));
        names.add(id, new RoutineName(module, functionName(id), home, name));
    }
    return new ItemNames(move(structs), move(names));
}

export function routinePath(item: RoutineName): string {
    return concat("crate::", concat(item.scope(), concat("::", item.name)));
}
