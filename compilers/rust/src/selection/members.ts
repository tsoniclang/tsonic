import { Id } from "@base/identity/id";
import type { Instance } from "@core/bodies/function";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { is, move, type borrow, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { StructNames } from "../layout/class.js";
import { environmentName } from "../layout/environment.js";
import { viewName } from "../layout/view.js";
import { loanName, unionName } from "../layout/union.js";
import type { Selected } from "./exports.js";
import { kindCallable, kindInterface, kindRecord, kindUnion } from "@types/domains/domains";
import type { TypeRow } from "@types/rows/type-rows";
import { findUnits } from "@platform/strings";
import { ItemNames, RoutineNames } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import { RoutineName } from "../tree/routine.js";
import type { OutputModules } from "./modules.js";
import type { Report } from "./report.js";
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
            words.occupy("", unionName(type));
            words.occupy("", loanName(type));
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
        const alias = selected.selection.names.alias(type);
        const name = alias === null ? concat("Record_", selected.selection.names.code(type)) : alias.name;
        reserveType(words, name);
        names.add(type, words.claim("", name));
    }
    return move(names);
}

function owner(program: Program, instance: Instance, report: Report | null, structs: StructNames): string | null {
    const type = instance.application.owner;
    if (type === null) {
        return null;
    }
    if (report !== null && report.supplies(program, type)) {
        return null;
    }
    const layout = program.classLayout(type);
    if (layout === null || layout.form.external !== null) {
        return null;
    }
    return concat("tsonic_types::", structs.name(type));
}

function spelling(instance: Instance): string {
    return instance.form.receiver !== null ? "new" : instance.name;
}

function reserve(words: mut<RustNames>, instance: Instance, home: string | null, worker: string, module: string): void {
    const name = spelling(instance);
    if (instance.form.yields) {
        words.occupy(module, concat("produce_", worker));
        words.occupy(module, concat("Walk_", worker));
    }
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
    const report = output.report;
    const structs = structNames(program, output);
    let words = new RustNames();
    let names = new RoutineNames(selection.bodies.instances);
    for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
        const row = rowAt(selection.demand, i);
        const id = row.subject;
        if (row.reason !== "Code") {
            continue;
        }
        if (is<Id<ClosureKey>>(id)) {
            words.occupy(modules.name(row.home), closureName(id));
        }
        if (!is<Id<InstanceKey>>(id)) {
            continue;
        }
        const instance: borrow<Instance> = program.instance(id);
        reserve(words, instance, owner(program, instance, report, structs), functionName(id), modules.name(row.home));
    }
    for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
        const row = rowAt(selection.demand, i);
        const id = row.subject;
        if (row.reason !== "Code" || !is<Id<InstanceKey>>(id)) {
            continue;
        }
        const instance: borrow<Instance> = program.instance(id);
        const home = owner(program, instance, report, structs);
        const module = modules.name(row.home);
        const name = words.claim(home === null ? module : home, spelling(instance));
        names.add(id, new RoutineName(module, functionName(id), home, name));
    }
    return new ItemNames(move(structs), move(names));
}

export function routinePath(item: RoutineName): string {
    return concat("crate::", concat(item.scope(), concat("::", item.name)));
}
