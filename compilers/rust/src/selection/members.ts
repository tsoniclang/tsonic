import { Constant, type Fact, type Need } from "@program/targets/needs/need";
import { question } from "../layout/questions.js";
import { OverloadKey } from "@core/storage/key";
import type { Families } from "../layout/definitions.js";
import { Id } from "@base/identity/id";
import type { Instance } from "@core/bodies/function";
import type { ClosureKey, InstanceKey, ModuleConstantKey } from "@core/storage/key";
import { Error, is, move, type borrow, type mut, type uint32 } from "@platform/core";
import { appendRow, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import { StructNames } from "../layout/class.js";
import { environmentName } from "../layout/environment.js";
import type { TypeNames } from "@program/types/public-names";
import { absence, tagged, UnionNames } from "../layout/union.js";
import { AsyncSequence, ConstructorBody, type Form, Host, SequenceBody } from "@program/targets/control/bodies";
import type { Selected } from "./exports.js";
import { kindCallable, kindInterface, kindRecord, labelOf } from "@types/domains/domains";
import { InterfaceType, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { ConstantNames, ItemNames, RoutineNames } from "../layout/layout.js";
import { findUnits, sliceUnits, unitLength } from "@platform/strings";
import { concat, decimal } from "../platform/format.js";
import { RoutineName } from "../tree/routine.js";
import { definitionHome, type OutputModules } from "./modules.js";

import { arrowName, closureName, functionName, RustNames, valueWord, constantWord, typeWord } from "./names.js";

// Unqualified Rust prelude names remain available in every file.
export function preludeName(text: string): boolean {
    const prelude =
        " Option Result Vec Box String Some None Ok Err Clone Copy Drop Sized Send Sync Self core std tsonic_runtime bool char str usize isize u8 u16 u32 u64 u128 i8 i16 i32 i64 i128 f32 f64 ";
    return findUnits(prelude, concat(" ", concat(text, " ")), 0) !== null;
}

function reserveType(words: mut<RustNames>, scope: string, text: string): void {
    words.reserve(scope, text);
    if (preludeName(text)) {
        words.occupy(scope, text);
    }
}

function definitionStem(program: Program, families: Families, stems: TypeNames, type: TypeId): string {
    if (families.applied(type)) {
        const nominal = program.classLayout(type);
        if (nominal !== null) {
            return nominal.name;
        }
        const record = families.source.record(type);
        if (record !== null) {
            const name = record.name;
            if (name !== null) {
                return name;
            }
        }
        const view = program.interfaceLayout(type);
        if (view !== null) {
            return view.name;
        }
    }
    return stems.plainType(type);
}

function moduleOf(
    program: Program,
    families: Families,
    output: Selected,
    modules: OutputModules,
    type: TypeId,
): string {
    const home = definitionHome(program, output.selection, families, type);
    return home === null ? "tsonic_types" : modules.name(home);
}

function payloadWord(program: Program, stems: TypeNames, arm: TypeId, closed: boolean, style: boolean): string {
    const kind = program.types.kind(arm);
    if (stems.home(arm) === null && !kind.same(kindRecord) && !program.types.applied(arm)) {
        return labelOf(kind);
    }
    return typeWord(closed ? stems.type(arm) : stems.plainType(arm), style);
}

// A module is needed only for homonyms in the same enum or in the shared types file.
function fromFile(stems: TypeNames, id: TypeId, name: string, style: boolean, parent: boolean): string {
    const home = stems.home(id);
    if (home === null) {
        return name;
    }
    const path = stems.path(home);
    let start: uint32 = 0;
    let previous: uint32 = 0;
    for (;;) {
        const slash = findUnits(path, "/", start);
        if (slash === null) {
            break;
        }
        previous = start;
        start = slash + 1;
    }
    const file = typeWord(sliceUnits(path, start, unitLength(path)) ?? "", style);
    if (start !== 0 && (parent || file === name)) {
        const directory = sliceUnits(path, previous, start - 1) ?? "";
        return concat(typeWord(directory, style), name);
    }
    return concat(file, name);
}

function reserveQualified(words: mut<RustNames>, stems: TypeNames, id: TypeId, name: string, style: boolean): void {
    words.reserve("closed", name);
    words.reserve("file", fromFile(stems, id, name, style, false));
}

function qualifiedType(words: RustNames, stems: TypeNames, id: TypeId, name: string, style: boolean): string {
    if (!words.repeated("closed", name)) {
        return name;
    }
    const file = fromFile(stems, id, name, style, false);
    return words.repeated("file", file) ? fromFile(stems, id, name, style, true) : file;
}

function caseNames(program: Program, stems: TypeNames, root: TypeId, style: boolean, output: mut<UnionNames>): void {
    let words = new RustNames();
    const count = program.types.memberCount(root);
    for (let i: uint32 = 0; i < count; i += 1) {
        const arm = program.types.member(root, i);
        if (!absence(program, arm)) {
            words.reserve("plain", payloadWord(program, stems, arm, false, style));
            const closed = payloadWord(program, stems, arm, true, style);
            reserveQualified(words, stems, arm, closed, style);
        }
    }
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        for (let i: uint32 = 0; i < count; i += 1) {
            const arm = program.types.member(root, i);
            if (absence(program, arm)) {
                continue;
            }
            const short = payloadWord(program, stems, arm, false, style);
            const full = words.repeated("plain", short) ? payloadWord(program, stems, arm, true, style) : short;
            const name = qualifiedType(words, stems, arm, full, style);
            if (pass === 0) {
                words.reserve("", name);
            } else {
                output.add(root, arm, words.claimType("", name));
            }
        }
    }
}

function aliasUnion(program: Program, families: Families, output: mut<UnionNames>, type: TypeId): void {
    const first = families.groups().type(type);
    if (first.same(type)) {
        return;
    }
    const root = program.types.withoutAbsence(type);
    const representative = program.types.withoutAbsence(first);
    output.alias(root, representative);
    const family = families.source.union(type);
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const item = program.types.member(type, i);
        if (!absence(program, item)) {
            const member = family === null ? null : families.source.arm(family.pattern, type, item);
            const corresponding =
                member === null || family === null ? null : families.source.arm(first, family.pattern, member);
            if (corresponding === null) {
                throw new Error("Missing selected Rust variant");
            }
            output.aliasArm(root, item, representative, corresponding);
        }
    }
}

function nameUnions(
    program: Program,
    selected: Selected,
    style: boolean,
    words: mut<RustNames>,
    families: Families,
): UnionNames {
    let output = new UnionNames();
    const stems: borrow<TypeNames> = selected.selection.facts.names;
    const scope = "tsonic_types";
    for (let pass: uint32 = 0; pass < 3; pass += 1) {
        for (let i: uint32 = 0; i < selected.structs.types.count(); i += 1) {
            const type = selected.structs.types.at(i);
            if (!tagged(program, type) || !families.groups().type(type).same(type)) {
                continue;
            }
            const root = program.types.withoutAbsence(type);
            const short = typeWord(families.source.unionName(type), style);
            const source = stems.home(root) === null ? type : root;
            if (pass === 0) {
                reserveQualified(words, stems, source, short, style);
                continue;
            }
            const name = qualifiedType(words, stems, source, short, style);
            const loan = concat(name, "Loan");
            if (pass === 1) {
                reserveType(words, scope, name);
                reserveType(words, scope, loan);
            } else {
                const value = words.claimType(scope, name);
                output.define(root, value, words.claimType(scope, loan));
                caseNames(program, stems, root, style, output);
            }
        }
    }
    return move(output);
}

function contractWord(program: Program, families: Families, i: uint32, style: boolean): string {
    const witness = rowAt(families.bounds.witnesses, i);
    const key = witness.requirement;
    if (is<OverloadKey>(key)) {
        const source = families.requirements.need(witness.need).own;
        const body = families.requirements.functionBody(source);
        const caller = body === null ? program.name(key.member) : program.instance(body).name;
        return concat(typeWord(caller, style), "Operation");
    }
    const head = program.types.at(key.contract).shape;
    if (!is<InterfaceType>(head)) {
        throw new Error("Missing Rust contract head");
    }
    return typeWord(program.name(head.declaration), style);
}

export function structNames(
    program: Program,
    selected: Selected | null,
    modules: OutputModules | null,
    families: Families | null,
): StructNames {
    const style = modules === null || modules.styleNames;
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
            reserveType(
                words,
                "tsonic_types",
                nominal.form.external === null ? typeWord(nominal.name, style) : nominal.name,
            );
        }
        const kind = program.types.kind(type);
        if (kind.same(kindCallable)) {
            words.occupy("tsonic_types", arrowName(type));
        }
    }
    if (selected === null || modules === null || families === null) {
        // Native discovery precedes selection. Here only nominal shapes are available.
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            const nominal = program.classLayout(type);
            if (nominal !== null) {
                const word = nominal.form.external === null ? typeWord(nominal.name, style) : nominal.name;
                names.add(type, "tsonic_types", nominal.name, words.claimType("tsonic_types", word));
            }
        }
        return move(names);
    }
    reserveContracts(program, families, words, style);
    const stems: borrow<TypeNames> = selected.selection.facts.names;
    let plain = new RustNames();
    for (let i: uint32 = 0; i < selected.structs.types.count(); i += 1) {
        const type = selected.structs.types.at(i);
        const home = stems.home(type);
        if (home !== null && families.applied(type) && program.classLayout(type) !== null) {
            const alias = stems.applicationAlias(type, home);
            if (alias !== null) {
                reserveType(words, modules.name(home), typeWord(alias, style));
            }
        }
        if (!families.groups().type(type).same(type)) {
            continue;
        }
        if (
            program.classLayout(type) !== null ||
            program.types.kind(type).same(kindRecord) ||
            program.types.kind(type).same(kindInterface)
        ) {
            const scope = moduleOf(program, families, selected, modules, type);
            plain.reserve(scope, typeWord(definitionStem(program, families, stems, type), style));
            plain.reserve(concat("closed:", scope), typeWord(stems.type(type), style));
        }
    }
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        for (let i: uint32 = 0; i < selected.structs.types.count(); i += 1) {
            const type = selected.structs.types.at(i);
            if (!families.groups().type(type).same(type)) {
                continue;
            }
            if (
                program.classLayout(type) === null &&
                !program.types.kind(type).same(kindRecord) &&
                !program.types.kind(type).same(kindInterface)
            ) {
                continue;
            }
            const scope = moduleOf(program, families, selected, modules, type);
            const short = typeWord(definitionStem(program, families, stems, type), style);
            const source =
                !families.applied(type) && plain.repeated(scope, short)
                    ? stems.type(type)
                    : definitionStem(program, families, stems, type);
            const name = typeWord(source, style);
            const collision = name !== source && plain.repeated(concat("closed:", scope), name);
            const word = collision ? fromFile(stems, type, name, style, false) : name;
            if (pass === 0) {
                reserveType(words, scope, word);
            } else {
                names.add(type, scope, source, words.claimType(scope, word));
            }
        }
    }
    for (let i: uint32 = 0; i < selected.structs.types.count(); i += 1) {
        const type = selected.structs.types.at(i);
        const first = families.groups().type(type);
        if (!first.same(type) && !tagged(program, type)) {
            names.alias(type, first);
        }

        const home = stems.home(type);
        if (home === null || !families.applied(type) || program.classLayout(type) === null) {
            continue;
        }
        const alias = stems.applicationAlias(type, home);
        if (alias !== null) {
            const scope = modules.name(home);
            names.apply(type, scope, words.claimType(scope, typeWord(alias, style)));
        }
    }
    names.unions = nameUnions(program, selected, style, words, families);
    contractNames(program, families, names, words, style);
    appliedUnions(program, selected, families, names);
    return move(names);
}

function appliedUnions(program: Program, selected: Selected, families: Families, names: mut<StructNames>): void {
    for (let i: uint32 = 0; i < selected.structs.types.count(); i += 1) {
        const type = selected.structs.types.at(i);
        if (tagged(program, type) && families.applied(type)) {
            aliasUnion(program, families, names.unions, type);
        }
    }
}

function hasIdentity(families: Families): boolean {
    const declarations = families.requirements.declared();
    for (let i: uint32 = 0; i < declarations.count(); i += 1) {
        const fact: borrow<Fact> = declarations.at(new Id<Need>(i)).fact;
        if (is<Constant>(fact) && fact.identity) {
            return true;
        }
    }
    return false;
}

function reserveContracts(program: Program, families: Families, words: mut<RustNames>, style: boolean): void {
    const declared = families.requirements.declared();
    for (let i: uint32 = 0; i < declared.count(); i += 1) {
        if (question(program, declared, i) !== null) {
            reserveType(words, "tsonic_types", "HasFields");
            break;
        }
    }
    if (families.joins.patterns.count() !== 0) {
        reserveType(words, "tsonic_types", "Joined");
    }
    if (families.constructors.arities().count() !== 0) {
        reserveType(words, "tsonic_types", "Family");
    }
    if (hasIdentity(families)) {
        reserveType(words, "tsonic_types", "TypeKey");
    }
    if (families.disposals.any()) {
        reserveType(words, "tsonic_types", "Dispose");
        reserveType(words, "tsonic_types", "TryDispose");
    }
    if (families.requirements.evaluations.count() !== 0) {
        reserveType(words, "tsonic_types", "Evaluation");
    }
    if (families.bounds.readOwners.count() !== 0) {
        reserveType(words, "tsonic_types", "ReadForm");
    }
    if (families.bounds.foreign.count() !== 0) {
        reserveType(words, "tsonic_types", "EndWitness");
        reserveType(words, "tsonic_types", "EndRoute");
        reserveType(words, "tsonic_types", "TryEndRoute");
    }
    for (let i: uint32 = 0; i < rowCount(families.bounds.witnesses); i += 1) {
        if (families.bounds.group(i) === i) {
            reserveType(words, "tsonic_types", contractWord(program, families, i, style));
        }
    }
}

function contractNames(
    program: Program,
    families: Families,
    names: mut<StructNames>,
    words: mut<RustNames>,
    style: boolean,
): void {
    const declared = families.requirements.declared();
    for (let i: uint32 = 0; i < declared.count(); i += 1) {
        const name = question(program, declared, i) === null ? "" : words.claimType("tsonic_types", "HasFields");
        appendRow(names.questions, name);
    }
    for (let i: uint32 = 0; i < families.joins.patterns.count(); i += 1) {
        appendRow(names.joins, words.claimType("tsonic_types", "Joined"));
    }
    for (let i: uint32 = 0; i < families.constructors.arities().count(); i += 1) {
        appendRow(names.constructors, words.claimType("tsonic_types", "Family"));
    }
    if (hasIdentity(families)) {
        names.typeKey = words.claimType("tsonic_types", "TypeKey");
    }
    if (families.disposals.any()) {
        names.dispose = words.claimType("tsonic_types", "Dispose");
        names.tryDispose = words.claimType("tsonic_types", "TryDispose");
    }
    for (let i: uint32 = 0; i < families.requirements.evaluations.count(); i += 1) {
        appendRow(names.evaluations, words.claimType("tsonic_types", "Evaluation"));
    }
    if (families.bounds.readOwners.count() !== 0) {
        names.readForm = words.claimType("tsonic_types", "ReadForm");
    }
    if (families.bounds.foreign.count() !== 0) {
        names.endMarker = words.claimType("tsonic_types", "EndWitness");
        names.endRoute = words.claimType("tsonic_types", "EndRoute");
        names.tryEndRoute = words.claimType("tsonic_types", "TryEndRoute");
    }
    for (let i: uint32 = 0; i < rowCount(families.bounds.witnesses); i += 1) {
        const first = families.bounds.group(i);
        if (first !== i) {
            const prior: string = rowAt(names.contracts, first);
            appendRow(names.contracts, prior);
            continue;
        }
        const word = contractWord(program, families, i, style);
        appendRow(names.contracts, words.claimType("tsonic_types", word));
    }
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

function memberScope(families: Families, id: Id<InstanceKey>, type: TypeId | null, home: string | null): string | null {
    if (home === null || type === null || !families.applied(type) || families.generic(id)) {
        return home;
    }
    return concat(home, concat("#", decimal(type.position)));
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

export function itemNames(program: Program, output: Selected, modules: OutputModules, families: Families): ItemNames {
    const selection: borrow<Selection> = output.selection;
    const structs = structNames(program, output, modules, families);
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
        if (!families.groups().instance(id).same(id)) {
            continue;
        }
        const instance: borrow<Instance> = program.instance(id);
        const module = modules.name(row.home);
        const form = formOf(selection, id);
        if (is<SequenceBody | AsyncSequence>(form)) {
            words.occupy(module, concat("produce_", functionName(id)));
        }
        const home = owner(program, instance, structs);
        const scope = memberScope(families, id, instance.application.owner, home);
        plain.reserve(scope === null ? module : scope, spelling(instance, form));
    }
    for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
        const row = rowAt(selection.facts.demand, i);
        const id = row.subject;
        if (row.reason !== "Code" || !is<Id<InstanceKey>>(id)) {
            continue;
        }
        if (!families.groups().instance(id).same(id)) {
            continue;
        }
        const instance: borrow<Instance> = program.instance(id);
        const home = owner(program, instance, structs);
        const module = modules.name(row.home);
        const member = memberScope(families, id, instance.application.owner, home);
        const scope: borrow<string> = member === null ? module : member;
        const form = formOf(selection, id);
        const short = spelling(instance, form);
        const stem =
            plain.repeated(scope, short) && !families.generic(id) && !is<ConstructorBody>(form)
                ? selection.facts.names.instance(id)
                : short;
        reserve(words, module, member, valueWord(stem, modules.styleNames));
    }
    // A suffix taken by an open member is also occupied on every application.
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
            const row = rowAt(selection.facts.demand, i);
            const id = row.subject;
            if (row.reason !== "Code" || !is<Id<InstanceKey>>(id)) {
                continue;
            }
            if (!families.groups().instance(id).same(id)) {
                continue;
            }
            const instance: borrow<Instance> = program.instance(id);
            const home = owner(program, instance, structs);
            const module = modules.name(row.home);
            const member = memberScope(families, id, instance.application.owner, home);
            const specialized = home !== null && member !== null && member !== home;
            if (specialized !== (pass === 1)) {
                continue;
            }
            const scope: borrow<string> = member === null ? module : member;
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
                plain.repeated(scope, short) && !families.generic(id) && !is<ConstructorBody>(form)
                    ? selection.facts.names.instance(id)
                    : short;
            const name = words.scoped(
                scope,
                valueWord(stem, modules.styleNames),
                "",
                home !== null && scope !== home ? home : null,
            );
            names.add(id, new RoutineName(module, functionName(id), home, name, method));
        }
    }
    for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
        const row = rowAt(selection.facts.demand, i);
        const id = row.subject;
        if (row.reason === "Code" && is<Id<InstanceKey>>(id)) {
            const first = families.groups().instance(id);
            if (!first.same(id)) {
                names.alias(id, first);
            }
        }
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
