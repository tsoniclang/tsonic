import { Id } from "@base/identity/id";
import type { Instance } from "@core/bodies/function";
import type { ClosureKey, InstanceKey, ModuleConstantKey } from "@core/storage/key";
import { is, move, type borrow, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import { StructNames } from "../layout/class.js";
import { environmentName } from "../layout/environment.js";
import type { TypeNames } from "@program/types/public-names";
import { loanName, unionName } from "../layout/union.js";
import { AsyncSequence, ConstructorBody, type Form, Host, SequenceBody } from "@program/targets/control/bodies";
import type { Selected } from "./exports.js";
import { kindCallable, kindInterface, kindRecord, kindUnion } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { findUnits } from "@platform/strings";
import { ConstantNames, ItemNames, RoutineNames } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import { RoutineName } from "../tree/routine.js";
import type { OutputModules } from "./modules.js";

import { arrowName, closureName, functionName, RustNames, valueWord, constantWord } from "./names.js";

// Unqualified Rust prelude names remain available in every file.
function reserveType(words: mut<RustNames>, scope: string, text: string): void {
    const prelude =
        " Option Result Vec Box String Some None Ok Err Clone Copy Drop Sized Send Sync Self core std tsonic_runtime bool char str usize isize u8 u16 u32 u64 u128 i8 i16 i32 i64 i128 f32 f64 ";
    words.reserve(scope, text);
    if (findUnits(prelude, concat(" ", concat(text, " ")), 0) !== null) {
        words.occupy(scope, text);
    }
}

function moduleOf(output: Selected, modules: OutputModules, type: TypeId): string {
    const home = output.selection.facts.names.home(type);
    return home === null ? "tsonic_types" : modules.name(home);
}

export function structNames(program: Program, selected: Selected | null, modules: OutputModules | null): StructNames {
    let words = new RustNames();
    const count = program.types.count();
    let names = new StructNames(count);
    for (let i: uint32 = 0; i < program.closures(); i += 1) {
        words.occupy("tsonic_types", environmentName(new Id<ClosureKey>(i)));
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const type = new Id<TypeRow>(i);
        const nominal = program.classLayout(type);
        if (selected === null && nominal !== null) {
            reserveType(words, "tsonic_types", nominal.name);
        }
        const kind = program.types.kind(type);
        if (kind.same(kindCallable)) {
            words.occupy("tsonic_types", arrowName(type));
        } else if (kind.same(kindUnion)) {
            words.occupy("tsonic_types", unionName(program, type));
            words.occupy("tsonic_types", loanName(program, type));
        }
    }
    if (selected === null || modules === null) {
        // Native discovery precedes selection. Here only nominal shapes are available.
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            const nominal = program.classLayout(type);
            if (nominal !== null) {
                names.add(type, "tsonic_types", nominal.name, words.claim("tsonic_types", nominal.name));
            }
        }
        return move(names);
    }
    const stems: borrow<TypeNames> = selected.selection.facts.names;
    let plain = new RustNames();
    for (let i: uint32 = 0; i < selected.structs.types.count(); i += 1) {
        const type = selected.structs.types.at(i);
        if (
            program.classLayout(type) !== null ||
            program.types.kind(type).same(kindRecord) ||
            program.types.kind(type).same(kindInterface)
        ) {
            plain.reserve(moduleOf(selected, modules, type), stems.plainType(type));
        }
    }
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        for (let i: uint32 = 0; i < selected.structs.types.count(); i += 1) {
            const type = selected.structs.types.at(i);
            if (
                program.classLayout(type) === null &&
                !program.types.kind(type).same(kindRecord) &&
                !program.types.kind(type).same(kindInterface)
            ) {
                continue;
            }
            const scope = moduleOf(selected, modules, type);
            const short = stems.plainType(type);
            const name = plain.repeated(scope, short) ? stems.type(type) : short;
            if (pass === 0) {
                reserveType(words, scope, name);
            } else {
                names.add(type, scope, name, words.claim(scope, name));
            }
        }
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
    return structs.member(type);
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
    const structs = structNames(program, output, modules);
    let plain = new RustNames();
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
        }
        const home = owner(program, instance, structs);
        plain.reserve(home === null ? module : home, spelling(instance, form));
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
        const scope = home === null ? module : home;
        const form = formOf(selection, id);
        const short = spelling(instance, form);
        const stem =
            plain.repeated(scope, short) && !is<ConstructorBody>(form) ? selection.facts.names.instance(id) : short;
        reserve(words, module, home, stem);
        if (home !== null && valueWord(stem, modules.styleNames) === "clone") {
            words.occupy(home, "clone");
        }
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
        const scope = home === null ? module : home;
        const body = selection.body(selection.facts.bodies.instance(id), new Host());
        const form = body.form;
        const receiver = body.signature.receiver;
        const applied = instance.application.owner;
        const method =
            home !== null &&
            receiver !== null &&
            applied !== null &&
            !is<SequenceBody | AsyncSequence>(form) &&
            body.binding(receiver).type.same(applied);
        const short = spelling(instance, form);
        const stem =
            plain.repeated(scope, short) && !is<ConstructorBody>(form) ? selection.facts.names.instance(id) : short;
        const name = words.styled(
            scope,
            stem,
            valueWord(stem, modules.styleNames),
            modules.styleNames ? "_function" : "Function",
        );
        names.add(id, new RoutineName(module, functionName(id), home, name, method));
    }
    const constants = constantNames(program, selection, modules, words);
    return new ItemNames(move(structs), move(names), move(constants));
}

export function routinePath(item: RoutineName): string {
    return concat("crate::", concat(item.scope(), concat("::", item.name)));
}

function constantNames(
    program: Program,
    selection: Selection,
    modules: OutputModules,
    words: mut<RustNames>,
): ConstantNames {
    let constants = new ConstantNames(program.constants());
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
            const demand = rowAt(selection.facts.demand, i);
            const id = demand.subject;
            if (demand.reason !== "Constant" || !is<Id<ModuleConstantKey>>(id)) {
                continue;
            }
            const row = program.constant(id);
            const module = modules.name(row.module);
            const proposed = constantWord(row.name, modules.styleNames);
            if (pass === 0) {
                words.reserve(module, proposed);
                continue;
            }
            const name = words.claim(module, proposed);
            const path = concat("crate::", concat(module, concat("::", name)));
            constants.add(id.position, name, path);
        }
    }
    return move(constants);
}
