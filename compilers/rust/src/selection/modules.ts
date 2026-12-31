import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { is, move, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import type { ModuleId } from "@source/project";
import { findUnits, sliceUnits, startsAt, unitLength } from "@platform/strings";
import type { Link } from "./links.js";
import type { OutputStructs } from "./structs.js";
import { RustNames } from "./names.js";
import { concat } from "../platform/format.js";

import type { NativeAlias, Struct, Trait, SliceView } from "../tree/item.js";
import { TextIndex } from "@base/text/text-index";
import { numberedName } from "@base/text/digits";

export class OutputModule {
    readonly id: ModuleId;
    declarations: List<Struct | NativeAlias | Trait | SliceView>;
    path: string;
    name: string;
    functions: IdList<InstanceKey>;
    arrows: IdList<ClosureKey>;

    constructor(id: ModuleId, name: string, path: string) {
        this.declarations = createList<Struct | NativeAlias | Trait | SliceView>();
        this.path = path;
        this.name = name;
        this.id = id;
        this.arrows = new IdList<ClosureKey>();
        this.functions = new IdList<InstanceKey>();
    }
}

// The logical name may contain package directories. The diagnostic path never participates.
function basename(path: string): string {
    let start: uint32 = 0;
    for (;;) {
        const slash = findUnits(path, "/", start);
        if (slash === null) {
            break;
        }
        start = slash + 1;
    }
    const end = unitLength(path);
    if (end === start) {
        return "language";
    }
    return sliceUnits(path, start, end) ?? path;
}

// Only a path with a child occupies a module. A free function lives in the value namespace.
function occupyRoot(words: mut<RustNames>, path: string | null): void {
    if (path === null) {
        return;
    }
    let start: uint32 = startsAt(path, 0, "crate::") ? 7 : 0;
    if (startsAt(path, start, "r#")) {
        start += 2;
    }
    const end = findUnits(path, "::", start);
    if (end !== null && end > start) {
        words.occupy("", sliceUnits(path, start, end) ?? path);
    }
}

export function rootNames(aliases: List<string>, structs: OutputStructs, links: List<Link | null>): RustNames {
    let words = new RustNames();
    words.occupy("", "core");
    words.occupy("", "std");
    words.occupy("", "tsonic_types");
    words.occupy("", "tsonic_runtime");
    if (structs.exposed !== 0 || structs.sequences.count() !== 0) {
        words.occupy("", "types");
    }
    for (let i: uint32 = 0; i < rowCount(aliases); i += 1) {
        occupyRoot(words, rowAt(aliases, i));
    }
    for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
        occupyRoot(words, structs.path(i));
    }
    for (let i: uint32 = 0; i < rowCount(links); i += 1) {
        const row = rowAt(links, i);
        if (row === null) {
            continue;
        }
        occupyRoot(words, row.path);
        occupyRoot(words, row.close);
        occupyRoot(words, row.completion);
    }
    return move(words);
}

export class OutputModules {
    files: List<OutputModule>;
    private positions: Uint32Vector;

    constructor(
        program: Program,
        selection: Selection,
        structs: OutputStructs,
        roots: owned<RustNames>,
        prefix: string,
    ) {
        this.files = createList<OutputModule>();
        this.positions = zeros(program.modules());
        let words = move(roots);
        for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
            const row = rowAt(selection.facts.demand, i);
            if (row.reason !== "Code") {
                continue;
            }
            const id = row.subject;
            const home = row.home;
            this.include(home, selection, words);
            const index = this.positions.at(home.position) - 1;
            if (is<Id<InstanceKey>>(id)) {
                editRow(this.files, index).functions.append(id);
            } else if (is<Id<ClosureKey>>(id)) {
                editRow(this.files, index).arrows.append(id);
            }
        }
        for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
            const type = structs.types.at(i);
            const home = selection.facts.names.home(type);
            if (home !== null) {
                this.include(home, selection, words);
            }
        }
        let paths = new TextIndex(0xffff_fff0);
        let taken = new TextIndex(0xffff_fff0);
        for (let i: uint32 = 0; i < rowCount(this.files); i += 1) {
            paths.intern(rowAt(this.files, i).path);
        }
        for (let i: uint32 = 0; i < rowCount(this.files); i += 1) {
            const name = words.prefixed("", rowAt(this.files, i).name, prefix);
            const stem = rowAt(this.files, i).path;
            let path = stem;
            let suffix: uint32 = 2;
            while (taken.lookup(path) !== null || (suffix > 2 && paths.lookup(path) !== null)) {
                path = numberedName(stem, suffix);
                suffix += 1;
            }
            taken.intern(path);
            editRow(this.files, i).path = concat(path, ".rs");
            editRow(this.files, i).name = name;
        }
    }

    private include(this: mut<OutputModules>, id: ModuleId, selection: Selection, words: mut<RustNames>): void {
        if (this.positions.at(id.position) !== 0) {
            return;
        }
        const path = selection.facts.names.path(id);
        const part = basename(path);
        words.reserve("", part);
        appendRow(this.files, new OutputModule(id, part, path));
        this.positions.replace(id.position, rowCount(this.files));
    }

    declare(this: mut<OutputModules>, id: ModuleId, row: Struct | NativeAlias | Trait | SliceView): void {
        const position = this.positions.at(id.position) - 1;
        appendRow(editRow(this.files, position).declarations, row);
    }

    name(id: ModuleId): string {
        return rowAt(this.files, this.positions.at(id.position) - 1).name;
    }
}
