import type { mut, uint32 } from "@platform/core";
import type { Mark } from "../tree/attribute.js";
import type { Run } from "../tree/run.js";
import type { Tree } from "../tree/tree.js";
import { decimal } from "../platform/format.js";
import { quote } from "./words.js";
import type { Writer } from "./writer.js";

// A fixed name belongs only to its forwarding entry.
export function attributes(out: mut<Writer>, tree: Tree, rows: Run<Mark> | null, field: uint32 | null): string | null {
    if (rows === null) {
        return null;
    }
    let symbol: string | null = null;
    for (let i: uint32 = 0; i < rows.count; i += 1) {
        const mark = tree.attributes.at(tree.attributes.item(rows, i));
        const position = mark.field;
        if (field === null ? position !== null : position === null || position !== field) {
            continue;
        }
        if (mark.name === "cname") {
            symbol = mark.text;
            continue;
        }
        out.text("#[");
        if (mark.name === "align") {
            out.text("repr(align(");
            out.text(decimal(mark.bytes));
            out.text("))");
        } else if (mark.name === "derive") {
            out.text("derive(");
            out.text(mark.text);
            out.text(")");
        } else if (mark.name === "deprecated") {
            out.text("deprecated(note = ");
            quote(out, mark.text);
            out.text(")");
        } else {
            out.text(mark.name);
        }
        out.text("]");
        out.line();
    }
    return symbol;
}

export function exportName(out: mut<Writer>, symbol: string): void {
    out.text("// SAFETY: unique checked symbol. The final link must preserve it and the declared scalar ABI.");
    out.line();
    out.text("#[unsafe(export_name = ");
    quote(out, symbol);
    out.text(")]");
    out.line();
}

export function comments(out: mut<Writer>, tree: Tree, lines: Run<string> | null): void {
    if (lines === null) {
        return;
    }
    for (let i: uint32 = 0; i < lines.count; i += 1) {
        out.text(tree.comments.at(tree.comments.item(lines, i)));
        out.line();
    }
}
