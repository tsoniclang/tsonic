import { PairIndex } from "@base/identity/pair-index";
import { zeros } from "@base/identity/uint32-vector";
import { TextIndex } from "@base/text/text-index";
import { type borrow, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Module } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { TypeNames } from "@program/types/public-names";
import type { TypeId } from "@types/rows/type-rows";
import { Forms, valueType } from "../emit/types/typing.js";
import { kindSequence, kindAsyncSequence, kindCallable } from "@types/domains/domains";
import type { ClassLayout, InterfaceLayout } from "@core/storage/layout";
import { concat, decimal } from "../platform/format.js";
import { nativeOwner } from "../layout/class.js";
import { viewName } from "../layout/view.js";
import { tagged, unionName, loanName, loanPath, partName } from "../layout/union.js";
import type { Layout } from "../layout/layout.js";
import { arrowName, publicIdentifier, publicWord, qualified } from "../selection/names.js";
import type { OutputStructs } from "../selection/structs.js";
import { PublicName } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import { RustPublicType } from "./manifest.js";

class Projection {
    readonly type: TypeId;
    readonly home: Module | null;
    readonly source: string;
    readonly target: string;
    readonly category: string;
    constructor(type: TypeId, home: Module | null, source: string, target: string, category: string) {
        this.type = type;
        this.home = home;
        this.source = source;
        this.target = target;
        this.category = category;
    }
}

function projection(program: Program, names: TypeNames, type: TypeId, layout: Layout): Projection | null {
    const nominal: borrow<ClassLayout | null> = program.classLayout(type);
    const view: borrow<InterfaceLayout | null> = program.interfaceLayout(type);
    if (nominal !== null || view !== null) {
        const suffix = program.types.argumentCount(type) === 0 ? "" : concat("_", names.code(type));
        if (nominal !== null) {
            const home = program.module(program.site(nominal.origin).module);
            return new Projection(type, home, concat(nominal.name, suffix), layout.structs.name(type), "class");
        }
        if (view !== null) {
            const home = program.module(program.site(view.origin).module);
            return new Projection(type, home, concat(view.name, suffix), viewName(type), "interface");
        }
    }
    const alias = names.alias(type);
    const home = alias === null ? null : program.module(program.site(alias.origin).module);
    const code = names.code(type);
    if (program.types.kind(type).same(kindSequence) || program.types.kind(type).same(kindAsyncSequence)) {
        return new Projection(type, home, alias === null ? concat("Sequence_", code) : alias.name, "", "sequence");
    }
    if (program.types.kind(type).same(kindCallable)) {
        return new Projection(
            type,
            home,
            alias === null ? concat("Function_", code) : alias.name,
            arrowName(type),
            "function",
        );
    }
    if (tagged(program, type)) {
        return new Projection(
            type,
            home,
            alias === null ? concat("Union_", code) : alias.name,
            unionName(program, type),
            "union",
        );
    }
    return new Projection(
        type,
        home,
        alias === null ? concat("Record_", code) : alias.name,
        layout.structs.name(type),
        "record",
    );
}

function parts(program: Program, names: TypeNames, type: TypeId, item: mut<RustPublicType>): void {
    const fields = program.fieldsOf(type);
    if (program.types.kind(type).same(kindSequence) || program.types.kind(type).same(kindAsyncSequence)) {
        appendRow(item.parts, partName(program, names, program.types.argument(type, 0)));
    } else if (fields !== null) {
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            if (!field.restricted) {
                appendRow(item.parts, concat(field.name, concat(": ", partName(program, names, field.type))));
            }
        }
    } else if (tagged(program, type)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            appendRow(item.parts, partName(program, names, program.types.member(type, i)));
        }
    } else if (program.types.kind(type).same(kindCallable)) {
        for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
            appendRow(item.parts, partName(program, names, program.types.parameterType(type, i)));
        }
        appendRow(item.parts, concat("result: ", partName(program, names, program.types.resultType(type))));
    } else {
        const view: borrow<InterfaceLayout | null> = program.interfaceLayout(type);
        if (view === null) {
            return;
        }
        for (let i: uint32 = 0; i < view.requirements.count; i += 1) {
            const signature = program.requirement(program.requirementAt(type, i)).signature;
            appendRow(
                item.parts,
                concat("call_", concat(decimal(i), concat(": ", partName(program, names, signature.result)))),
            );
        }
    }
}

export class Spellings {
    private seen: TextIndex;
    private repeated: TextIndex;
    constructor() {
        this.seen = new TextIndex(0xffff_fff0);
        this.repeated = new TextIndex(0xffff_fff0);
    }
    add(this: mut<Spellings>, name: string, home: Module | null): void {
        this.note(name);
        // A qualified path contains :: and cannot be a source identifier.
        if (home !== null) {
            this.note(qualified(home.name, publicIdentifier(name)));
        }
    }
    private note(this: mut<Spellings>, name: string): void {
        if (this.seen.lookup(name) !== null) {
            this.repeated.intern(name);
        } else {
            this.seen.intern(name);
        }
    }
    private spelling(name: string, home: Module | null, word: string): string {
        if (this.repeated.lookup(name) === null) {
            return word;
        }
        if (home === null) {
            return qualified("", word);
        }
        const path = qualified(home.name, word);
        if (this.repeated.lookup(qualified(home.name, publicIdentifier(name))) === null) {
            return path;
        }
        return concat("ts0_package_", concat(publicWord(home.packageInstance), concat("::", path)));
    }
    get(name: string, home: Module | null): string {
        return this.spelling(name, home, publicIdentifier(name));
    }
    helper(name: string, home: Module | null, suffix: string): string {
        const proposed = concat(name, suffix);
        const used = this.seen.lookup(proposed) !== null;
        const chosen = used ? concat("ts0_helper_", publicIdentifier(proposed)) : publicIdentifier(proposed);
        return this.spelling(name, home, chosen);
    }
}

export function exposeTypes(
    root: mut<Tree>,
    program: Program,
    structs: OutputStructs,
    layout: Layout,
    names: TypeNames,
): List<RustPublicType> {
    // Group selected spellings once in source order, without exposing unselected types.
    let aliases = new PairIndex();
    let counts = zeros(program.types.count());
    for (let i: uint32 = 0; i < program.aliases(); i += 1) {
        const alias = program.alias(i);
        if (!names.selected(alias.root)) {
            continue;
        }
        const key = alias.type.position;
        const count = counts.at(key);
        aliases.insert(key, count, i);
        counts.replace(key, count + 1);
    }
    let rows = createList<Projection>();
    let spellings = new Spellings();
    for (let i: uint32 = 0; i < structs.exposed + structs.sequences.count(); i += 1) {
        const type = i < structs.exposed ? structs.types.at(i) : structs.sequences.at(i - structs.exposed);
        const row = projection(program, names, type, layout);
        if (row === null) {
            continue;
        }
        spellings.add(row.source, row.home);
        for (let j: uint32 = 0; j < counts.at(type.position); j += 1) {
            const index = aliases.lookup(type.position, j);
            if (index === null) {
                continue;
            }
            const alias = program.alias(index);
            if (alias.name !== row.source) {
                spellings.add(alias.name, program.module(alias.root));
            }
        }
        appendRow(rows, move(row));
    }
    let result = createList<RustPublicType>();
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        const name = spellings.get(row.source, row.home);
        const representation = row.target === "" ? valueType(root, new Forms(program, layout), row.type) : null;
        if (row.target !== "") {
            root.usage.name(concat("crate::tsonic_types::", row.target));
        }
        root.publicNames.add(new PublicName(row.target, name, representation));
        const home = row.home;
        let item = new RustPublicType(name, row.category, home === null ? "" : home.name);
        item.nativeOwner = nativeOwner(program, row.type);
        item.extended = names.collided(row.type);
        parts(program, names, row.type, item);
        for (let j: uint32 = 0; j < counts.at(row.type.position); j += 1) {
            const index = aliases.lookup(row.type.position, j);
            if (index === null) {
                continue;
            }
            const alias = program.alias(index);
            if (alias.name === row.source) {
                continue;
            }
            const second = spellings.get(alias.name, program.module(alias.root));
            if (second === name) {
                continue;
            }
            root.publicNames.add(new PublicName(row.target, second, representation));
            appendRow(item.aliases, second);
        }
        if (layout.sliced(row.type)) {
            root.publicNames.add(
                new PublicName(concat(row.target, "_Read"), spellings.helper(row.source, row.home, "_Read"), null),
            );
        }
        if (tagged(program, row.type)) {
            root.usage.name(loanPath(program, row.type));
            root.publicNames.add(
                new PublicName(loanName(program, row.type), spellings.helper(row.source, row.home, "_Loan"), null),
            );
        }
        appendRow(result, move(item));
    }
    return move(result);
}
