import { snakeCase, pascalCase, upperSnakeCase } from "@base/text/name-style";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { numberedName } from "@base/text/digits";
import { rustUppercase, rustUnstable, combiningOrder, pairOffsets, pairTails } from "./identifiers.js";
import { has, numberAt, rowOf } from "@base/text/scalar-rows";
import { Error, type mut, type uint32 } from "@platform/core";
import { TextIndex } from "@base/text/text-index";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { startsAt, findUnits, sliceUnits, scalarAt, unitLength } from "@platform/strings";
import { unitWidth } from "@platform/text";
import { validPath } from "./links.js";
import type { TypeId } from "@types/rows/type-rows";
import type { ClosureId, InstanceId, ExternalId } from "@core/storage/key";
import { concat, decimal } from "../platform/format.js";

export function functionName(id: InstanceId): string {
    return concat("f", decimal(id.position));
}

export function externalName(id: ExternalId): string {
    return concat("external_", decimal(id.position));
}

export function supplierTag(id: TypeId): string {
    return concat("From", decimal(id.position));
}
export function arrowName(id: TypeId): string {
    return concat("Function", decimal(id.position));
}
export function arrowPath(id: TypeId): string {
    return concat("crate::tsonic_types::", arrowName(id));
}
export function closureName(id: ClosureId): string {
    return concat("closure_", decimal(id.position));
}

function combining(c: uint32): uint32 {
    const row = rowOf(combiningOrder, 6, c);
    if (row === null || numberAt(combiningOrder, row, 4) !== c) {
        return 0;
    }
    return numberAt(combiningOrder, row + 4, 2);
}

function changes(first: uint32, next: uint32): boolean {
    if (first >= 0x1100 && first <= 0x1112 && next >= 0x1161 && next <= 0x1175) {
        return true;
    }
    if (first >= 0xac00 && first <= 0xd7a3 && (first - 0xac00) % 28 === 0 && next >= 0x11a8 && next <= 0x11c2) {
        return true;
    }
    const row = rowOf(pairOffsets, 10, first);
    if (row === null || numberAt(pairOffsets, row, 4) !== first) {
        return false;
    }
    const start = numberAt(pairOffsets, row + 4, 4);
    const count = numberAt(pairOffsets, row + 8, 2);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (numberAt(pairTails, start + i * 4, 4) === next) {
            return true;
        }
    }
    return false;
}

// Rust compares identifiers in NFC. Only an unblocked composition or
// a change in canonical order requires escaping an already stable scalar.
function stable(text: string): boolean {
    let offset: uint32 = 0;
    let starter: uint32 = 0;
    let last: uint32 = 0;
    while (offset < unitLength(text)) {
        const c = scalarAt(text, offset);
        if (c === null || (c >= 128 && has(rustUnstable, c))) {
            return false;
        }
        const rank: uint32 = c < 128 ? 0 : combining(c);
        if (rank !== 0 && last > rank) {
            return false;
        }
        if (c >= 128 && (last === 0 || last < rank) && changes(starter, c)) {
            return false;
        }
        if (rank === 0) {
            starter = c;
        }
        last = rank;
        offset += unitWidth(c);
    }
    return true;
}

// Rust Reference, edition 2024. A raw prefix cannot turn a path
// root or the wildcard into an ordinary identifier.
export function publicWord(text: string): string {
    if (text === "_" || text === "self" || text === "Self" || text === "super" || text === "crate") {
        return concat("_", text);
    }
    if (findUnits(text, ":", 0) === null && validPath(text) && stable(text)) {
        return startsAt(text, 0, "ts0_") || text === "_ts0_stride" ? concat("source_", text) : text;
    }
    let result = "";
    let offset: uint32 = 0;
    while (offset < unitLength(text)) {
        const c = scalarAt(text, offset);
        if (c === null) {
            break;
        }
        const end = offset + unitWidth(c);
        const token = sliceUnits(text, offset, end) ?? "_";
        if (offset === 0 && !validPath(token) && validPath(concat("_", token))) {
            result = "_";
        }
        const next = concat(result, token);
        result = c !== 58 && validPath(concat("_", token)) && stable(next) ? next : concat(result, "_");
        offset = end;
    }
    return result === "" || result === "_" ? "__" : result;
}

export function fieldParameter(word: string, styleNames: boolean, index: uint32): string | null {
    if (!styleNames) {
        return null;
    }
    let offset: uint32 = 0;
    while (true) {
        const c = scalarAt(word, offset);
        if (c === null) {
            return null;
        }
        if (c >= 128 && has(rustUppercase, c)) {
            return concat("ts0_field", decimal(index));
        }
        offset += unitWidth(c);
    }
}

export function getterName(word: string, styleNames: boolean): string {
    const start: uint32 = startsAt(word, 0, "r#") ? 2 : 0;
    let at = start;
    while (styleNames && startsAt(word, at, "_")) {
        at += 1;
    }
    const prefix = sliceUnits(word, start, at) ?? "";
    const field = sliceUnits(word, at, unitLength(word)) ?? word;
    return concat(prefix, concat("get_", field));
}

export function typeWord(source: string, styleNames: boolean): string {
    return styleNames ? pascalCase(source) : source;
}

export function valueWord(source: string, styleNames: boolean): string {
    return styleNames ? snakeCase(source) : source;
}

export function constantWord(source: string, styleNames: boolean): string {
    return styleNames ? upperSnakeCase(source) : source;
}

export function moduleWord(source: string, styleNames: boolean): string {
    const part = startsAt(source, 0, "@") ? (sliceUnits(source, 1, unitLength(source)) ?? source) : source;
    return publicWord(valueWord(part, styleNames));
}

export function validModulePrefix(text: string): boolean {
    return (
        text === "" ||
        (startsAt(text, 0, "ts0_") && findUnits(text, ":", 0) === null && validPath(text) && stable(text))
    );
}

export function operationName(name: string, need: uint32): string {
    return concat("ts0_", concat(snakeCase(name), concat("_", decimal(need))));
}

export function requirementName(name: string): string {
    return name === "end" ? "ts0_end" : publicIdentifier(name);
}

export function publicIdentifier(text: string): string {
    return identifier(publicWord(text));
}

// Strict and reserved words in the identifier positions the writer emits.
// Weak keywords have no special meaning there.
export function identifier(word: string): string {
    const keywords =
        " as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while abstract become box do final gen macro override priv try typeof unsized virtual yield ";
    return findUnits(keywords, concat(" ", concat(word, " ")), 0) === null ? word : concat("r#", word);
}

export function qualified(path: string, member: string, styleNames: boolean): string {
    let result = "";
    let start: uint32 = 0;
    for (;;) {
        const end = findUnits(path, "/", start);
        const limit = end === null ? unitLength(path) : end;
        const suffix = end === null && limit >= start + 3 && startsAt(path, limit - 3, ".ts");
        const part = sliceUnits(path, start, suffix ? limit - 3 : limit);
        if (part !== null) {
            result = concat(result, concat(identifier(moduleWord(part, styleNames)), "::"));
        }
        if (end === null) {
            return concat(result, member);
        }
        start = end + 1;
    }
}

// A source spelling is protected before the first suffix is chosen.
// Remember where each collision search stopped for many closed instances.
export class RustNames {
    private reserved: TextIndex;
    private used: TextIndex;
    private next: Uint32Vector;
    private counts: Uint32Vector;
    private chosen: TextIndex;
    private spellings: List<string>;

    constructor() {
        this.chosen = new TextIndex(0xffff_fff0);
        this.spellings = createList<string>();
        this.reserved = new TextIndex(0xffff_fff0);
        this.used = new TextIndex(0xffff_fff0);
        this.counts = new Uint32Vector(0xffff_fff0);
        this.next = new Uint32Vector(0xffff_fff0);
    }

    reserve(this: mut<RustNames>, scope: string, source: string): void {
        const index = this.reserved.intern(concat(scope, concat("::", source)));
        if (index === null) {
            throw new Error("Rust name limit");
        }
        this.next.extend(index + 1);
        this.counts.extend(index + 1);
        const count = this.counts.at(index) + 1;
        this.counts.replace(index, count);
    }

    repeated(scope: string, source: string): boolean {
        const index = this.reserved.lookup(concat(scope, concat("::", source)));
        return index !== null && this.counts.at(index) > 1;
    }

    moduleName(
        this: mut<RustNames>,
        scope: string,
        source: string,
        directory: boolean,
        stem: string,
        styleNames: boolean,
    ): string {
        const prefix = concat(scope, "::");
        let name = moduleWord(source, styleNames);
        if (this.used.lookup(concat(prefix, name)) !== null) {
            const suffix = styleNames ? (directory ? "_directory" : "_module") : directory ? "Directory" : "Module";
            name = concat(name, suffix);
            while (
                this.reserved.lookup(concat(prefix, name)) !== null ||
                this.used.lookup(concat(prefix, name)) !== null
            ) {
                name = concat(name, suffix);
            }
        }
        this.occupy(scope, name);
        return stem === "" ? identifier(name) : concat(stem, name);
    }

    styled(this: mut<RustNames>, scope: string, source: string, proposed: string, suffix: string): string {
        const prefix = concat(scope, "::");
        const index = this.chosen.intern(concat(prefix, source));
        if (index === null) {
            throw new Error("Rust spelling limit");
        }
        if (index < rowCount(this.spellings)) {
            return rowAt(this.spellings, index);
        }
        let word = publicWord(proposed);
        while (
            this.used.lookup(concat(prefix, word)) !== null ||
            (word !== source && this.reserved.lookup(concat(prefix, word)) !== null)
        ) {
            word = concat(word, suffix);
        }
        this.occupy(scope, word);
        const name = identifier(word);
        appendRow(this.spellings, name);
        return name;
    }

    available(this: mut<RustNames>, source: string): string | null {
        const key = publicWord(source);
        if (this.used.lookup(concat("::", key)) !== null) {
            return null;
        }
        this.occupy("", key);
        return identifier(key);
    }

    authored(scope: string, source: string): string {
        const word = publicWord(source);
        if (word === source) {
            return identifier(word);
        }
        const prefix = concat(scope, "::");
        let name = word;
        for (let i: uint32 = 2; this.reserved.lookup(concat(prefix, name)) !== null; i += 1) {
            name = numberedName(word, i);
        }
        return name;
    }

    occupy(this: mut<RustNames>, scope: string, name: string): void {
        const word = startsAt(name, 0, "r#") ? (sliceUnits(name, 2, unitLength(name)) ?? name) : name;
        if (this.used.intern(concat(scope, concat("::", word))) === null) {
            throw new Error("Rust name limit");
        }
    }

    // Reserve the next free upper camel case spelling in the same namespace as values.
    claimType(this: mut<RustNames>, scope: string, source: string): string {
        return this.allocate(scope, source, "", null, true);
    }

    claim(this: mut<RustNames>, scope: string, source: string): string {
        return this.prefixed(scope, source, "");
    }

    prefixed(this: mut<RustNames>, scope: string, source: string, stem: string): string {
        return this.scoped(scope, source, stem, null);
    }
    scoped(this: mut<RustNames>, scope: string, source: string, stem: string, parent: string | null): string {
        return this.allocate(scope, source, stem, parent, false);
    }

    private allocate(
        this: mut<RustNames>,
        scope: string,
        source: string,
        stem: string,
        parent: string | null,
        upper: boolean,
    ): string {
        const word = publicWord(source);
        const prefix = concat(scope, "::");
        const index = this.reserved.lookup(concat(prefix, source));
        if (index === null) {
            throw new Error("Missing Rust source name");
        }
        let suffix = this.next.at(index);
        for (;;) {
            const name = suffix === 0 ? word : upper ? concat(word, decimal(suffix)) : numberedName(word, suffix);
            const key = concat(prefix, name);
            const available = (suffix === 0 && source === word) || this.reserved.lookup(key) === null;
            suffix = suffix === 0 ? 2 : suffix + 1;
            const open = parent === null ? null : concat(parent, concat("::", name));
            if (open !== null && (this.reserved.lookup(open) !== null || this.used.lookup(open) !== null)) {
                continue;
            }
            if (!available || this.used.lookup(key) !== null) {
                continue;
            }
            this.occupy(scope, name);
            this.next.replace(index, suffix);
            return stem === "" ? identifier(name) : concat(stem, name);
        }
    }
}
