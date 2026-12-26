import type { mut, uint32 } from "@platform/core";
import type { Mark } from "../tree/attribute.js";
import type { Run } from "../tree/run.js";
import type { Tree } from "../tree/tree.js";
import { decimal } from "../platform/format.js";
import { quote } from "./words.js";
import type { Writer } from "./writer.js";

// A cname changes both the exported symbol and its calling convention.
export function attributes(out: mut<Writer>, tree: Tree, rows: Run<Mark> | null, field: uint32 | null): boolean {
    if (rows === null) return false;
    let c = false;
    for (let i: uint32 = 0; i < rows.count; i += 1) {
        const mark = tree.attributes.at(tree.attributes.item(rows, i));
        const position = mark.field;
        if (field === null ? position !== null : position === null || position !== field) continue;
        out.text("#[");
        if (mark.kind === "align") {
            out.text("repr(align(");
            out.text(decimal(mark.bytes));
            out.text("))");
        } else if (mark.kind === "derive") {
            out.text("derive(");
            out.text(mark.text);
            out.text(")");
        } else if (mark.kind === "cname") {
            c = true;
            out.text("unsafe(export_name = ");
            quote(out, mark.text);
            out.text(")");
        } else if (mark.kind === "deprecated") {
            out.text("deprecated(note = ");
            quote(out, mark.text);
            out.text(")");
        } else out.text(mark.kind);
        out.text("]");
        out.line();
    }
    return c;
}
