import { PairIndex } from "@base/identity/pair-index";
import { zeros } from "@base/identity/uint32-vector";
import { TextIndex } from "@base/text/text-index";
import { type owned, type borrow, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Module } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { TypeNames } from "@program/types/public-names";
import type { TypeId } from "@types/rows/type-rows";
import { Forms, valueType } from "../emit/types/typing.js";
import { kindSequence, kindAsyncSequence, kindCallable } from "@types/domains/domains";
import type { ClassLayout, InterfaceLayout } from "@core/storage/layout";
import { concat } from "../platform/format.js";
import { nativeOwner } from "../layout/class.js";
import { absence, tagged } from "../layout/union.js";
import type { Layout } from "../layout/layout.js";
import {
    RustNames,
    arrowName,
    requirementName,
    publicIdentifier,
    qualified,
    typeWord,
    valueWord,
} from "../selection/names.js";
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
    constructor(
        type: TypeId,
        home: Module | null,
        source: owned<string>,
        target: owned<string>,
        category: owned<string>,
    ) {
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
        const source = layout.structs.source(type);
        if (nominal !== null) {
            const home = program.module(program.site(nominal.origin).module);
            return new Projection(type, home, source, layout.structs.path(type), "class");
        }
        if (view !== null) {
            const home = program.module(program.site(view.origin).module);
            return new Projection(type, home, source, layout.structs.path(type), "interface");
        }
    }
    const alias = names.alias(type);
    const home = alias === null ? null : program.module(program.site(alias.origin).module);
    const source = names.plainType(type);
    if (program.types.kind(type).same(kindSequence) || program.types.kind(type).same(kindAsyncSequence)) {
        return new Projection(type, home, source, "", "sequence");
    }
    if (program.types.kind(type).same(kindCallable)) {
        return new Projection(type, home, source, concat("crate::tsonic_types::", arrowName(type)), "function");
    }
    if (tagged(program, type)) {
        return new Projection(
            type,
            home,
            home === null ? layout.structs.unions.name(program, type, false) : source,
            layout.structs.unions.path(program, type, false),
            "union",
        );
    }
    return new Projection(type, home, source, layout.structs.path(type), "record");
}

function parts(program: Program, layout: Layout, names: TypeNames, type: TypeId, item: mut<RustPublicType>): void {
    const fields = program.fieldsOf(type);
    if (program.types.kind(type).same(kindSequence) || program.types.kind(type).same(kindAsyncSequence)) {
        appendRow(item.parts, names.type(program.types.argument(type, 0)));
    } else if (fields !== null) {
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            if (!field.restricted) {
                appendRow(item.parts, concat(field.name, concat(": ", names.type(field.type))));
            }
        }
    } else if (tagged(program, type)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            const arm = program.types.member(type, i);
            appendRow(item.parts, absence(program, arm) ? "Null" : layout.structs.unions.variant(program, type, arm));
        }
    } else if (program.types.kind(type).same(kindCallable)) {
        for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
            appendRow(item.parts, names.type(program.types.parameterType(type, i)));
        }
        appendRow(item.parts, concat("result: ", names.type(program.types.resultType(type))));
    } else {
        const view: borrow<InterfaceLayout | null> = program.interfaceLayout(type);
        if (view === null) {
            return;
        }
        for (let i: uint32 = 0; i < view.requirements.count; i += 1) {
            const signature = program.requirement(program.requirementAt(type, i)).signature;
            appendRow(
                item.parts,
                concat(
                    requirementName(program.requirement(program.requirementAt(type, i)).name),
                    concat(": ", names.type(signature.result)),
                ),
            );
        }
    }
}

export class Spellings {
    private readonly styleNames: boolean;
    private readonly types: boolean;
    private names: RustNames;
    private seen: TextIndex;
    private repeated: TextIndex;
    constructor(styleNames: boolean, types: boolean) {
        this.styleNames = styleNames;
        this.types = types;
        this.names = new RustNames();
        this.seen = new TextIndex(0xffff_fff0);
        this.repeated = new TextIndex(0xffff_fff0);
    }
    add(this: mut<Spellings>, name: string, home: Module | null): void {
        const word = this.word(name);
        this.names.reserve("", word);
        this.note(word);
        // A qualified path contains :: and cannot be a source identifier.
        if (home !== null) {
            const path = qualified(home.name, publicIdentifier(word), this.styleNames);
            this.note(path);
        }
    }
    private word(name: string): string {
        return this.types ? typeWord(name, this.styleNames) : valueWord(name, this.styleNames);
    }
    private note(this: mut<Spellings>, name: string): void {
        if (this.seen.lookup(name) !== null) {
            this.repeated.intern(name);
        } else {
            this.seen.intern(name);
        }
    }
    private spelling(name: string, home: Module | null, word: string): string {
        if (this.repeated.lookup(this.word(name)) === null) {
            return word;
        }
        if (home === null) {
            return qualified("", word, this.styleNames);
        }
        const path = qualified(home.name, word, this.styleNames);
        if (this.repeated.lookup(qualified(home.name, publicIdentifier(this.word(name)), this.styleNames)) === null) {
            return path;
        }
        return qualified(home.packageInstance, path, this.styleNames);
    }
    shared(this: mut<Spellings>, name: string): void {
        this.repeated.intern(this.word(name));
    }
    get(name: string, home: Module | null): string {
        return this.spelling(name, home, this.names.authored("", this.word(name)));
    }
    helper(name: string, home: Module | null, suffix: string): string {
        const proposed = this.word(concat(name, suffix));
        const used = this.seen.lookup(proposed) !== null;
        const chosen = used ? concat("ts0_helper_", publicIdentifier(proposed)) : publicIdentifier(proposed);
        return this.spelling(name, home, chosen);
    }
}

function publicOwner(program: Program, layout: Layout, type: TypeId): TypeId {
    return program.classLayout(type) === null ? type : layout.families.groups.layout(type);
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
        const key = publicOwner(program, layout, alias.type).position;
        const count = counts.at(key);
        aliases.insert(key, count, i);
        counts.replace(key, count + 1);
    }
    let declared = zeros(program.types.count());
    let rows = createList<Projection>();
    let spellings = new Spellings(layout.styleNames, true);
    for (let i: uint32 = 0; i < structs.exposed + structs.sequences.count(); i += 1) {
        const type = i < structs.exposed ? structs.types.at(i) : structs.sequences.at(i - structs.exposed);
        const owner = publicOwner(program, layout, type).position;
        const prior = declared.at(owner);
        if (prior !== 0) {
            spellings.shared(rowAt(rows, prior - 1).source);
            continue;
        }
        const row = projection(program, names, type, layout);
        if (row === null) {
            continue;
        }
        declared.replace(owner, rowCount(rows) + 1);
        spellings.add(row.source, row.home);
        for (let j: uint32 = 0; j < counts.at(owner); j += 1) {
            const index = aliases.lookup(owner, j);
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
        const owner = publicOwner(program, layout, row.type).position;
        const name = spellings.get(row.source, row.home);
        const representation = row.target === "" ? valueType(root, new Forms(program, layout), row.type) : null;
        if (row.target !== "") {
            root.usage.name(row.target);
        }
        root.publicNames.add(new PublicName(row.target, name, representation));
        const home = row.home;
        let item = new RustPublicType(name, row.category, home === null ? "" : home.name);
        item.nativeOwner = nativeOwner(program, row.type);
        item.extended = names.collided(row.type);
        parts(program, layout, names, row.type, item);
        for (let j: uint32 = 0; j < counts.at(owner); j += 1) {
            const index = aliases.lookup(owner, j);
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
            root.usage.name(layout.structs.unions.path(program, row.type, true));
            root.publicNames.add(
                new PublicName(
                    layout.structs.unions.path(program, row.type, true),
                    spellings.helper(row.source, row.home, "Loan"),
                    null,
                ),
            );
        }
        appendRow(result, move(item));
    }
    return move(result);
}
