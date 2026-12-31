import { type borrow, type mut, type uint32, Error } from "@platform/core";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import { findUnits, sliceUnits, startsAt, unitLength } from "@platform/strings";
import { TextIndex } from "@base/text/text-index";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { Module } from "../../tree/item.js";
import { quote } from "../words.js";
import type { Writer } from "../writer.js";

class Branch {
    sibling: string | null;
    readonly name: string;
    readonly path: string;
    children: Uint32Vector;

    constructor(name: string, path: string) {
        this.sibling = null;
        this.name = name;
        this.path = path;
        this.children = new Uint32Vector(0xffff_fff0);
    }
}

// An application omits its package from the Rust path. Its first visible
// directory therefore needs the entire physical prefix in the path attribute.
function firstEnd(file: Module): uint32 {
    let end = unitLength(file.path);
    let at: uint32 = 0;
    for (;;) {
        const separator = findUnits(file.name, "::", at);
        if (separator === null) {
            return end;
        }
        at = separator + 2;
        while (end > 0) {
            end -= 1;
            if (startsAt(file.path, end, "/")) {
                break;
            }
        }
    }
}

function add(rows: mut<List<Branch>>, seen: mut<TextIndex>, file: Module): void {
    let parent: uint32 = 0;
    let start: uint32 = 0;
    let base: uint32 = 0;
    let limit = firstEnd(file);
    for (;;) {
        const cut = findUnits(file.name, "::", start);
        const end = cut ?? unitLength(file.name);
        const scope = sliceUnits(file.name, 0, end) ?? file.name;
        const key = seen.intern(scope);
        if (key === null) {
            throw new Error("Rust module limit");
        }
        const index = key + 1;
        if (index === rowCount(rows)) {
            const name = sliceUnits(file.name, start, end) ?? file.name;
            const path = sliceUnits(file.path, base, limit) ?? file.path;
            appendRow(rows, new Branch(name, path));
            editRow(rows, parent).children.append(index);
        }
        if (cut === null) {
            editRow(rows, index).sibling = file.sibling;
            return;
        }
        parent = index;
        start = cut + 2;
        base = limit + 1;
        limit = findUnits(file.path, "/", base) ?? unitLength(file.path);
    }
}

function declare(out: mut<Writer>, rows: List<Branch>, parent: uint32, root: boolean): void {
    const children: borrow<Uint32Vector> = rowAt(rows, parent).children;
    for (let i: uint32 = 0; i < children.count(); i += 1) {
        const key = children.at(i);
        const branch = rowAt(rows, key);
        if (parent === 0) {
            out.bind(branch.name);
        }
        const sibling = branch.sibling;
        if (sibling !== null) {
            out.text("pub(crate) use crate::");
            out.text(sibling);
            out.text(" as ");
            out.text(branch.name);
            out.text(";");
            out.line();
            continue;
        }
        const leaf = branch.children.count() === 0;
        if (leaf) {
            out.text("#[allow(deprecated)]");
            out.line();
        }
        if (leaf || branch.name !== branch.path) {
            out.text("#[path = ");
            quote(out, branch.path);
            out.text("] ");
        }
        out.text(root && parent === 0 ? "mod " : "pub(crate) mod ");
        out.text(branch.name);
        if (leaf) {
            out.text(";");
        } else {
            out.text(" {");
            out.depth += 1;
            out.line();
            declare(out, rows, key, root);
            out.depth -= 1;
            out.line();
            out.text("}");
        }
        if (i + 1 < children.count()) {
            out.line();
        }
    }
}

export function directories(out: mut<Writer>, files: List<Module>, root: boolean): void {
    let rows = createList<Branch>();
    let seen = new TextIndex(0xffff_fff0);
    appendRow(rows, new Branch("", ""));
    for (let i: uint32 = 0; i < rowCount(files); i += 1) {
        add(rows, seen, rowAt(files, i));
    }
    declare(out, rows, 0, root);
}
