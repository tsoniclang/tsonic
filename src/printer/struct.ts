import type { mut, uint32 } from "@platform/core";
import { decimal } from "../platform/format.js";
import type { Struct } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import { block } from "./statement.js";
import { printType } from "./types.js";
import type { Writer } from "./writer.js";

export function structure(out: mut<Writer>, tree: Tree, row: Struct): void {
    if (row.copies) {
        out.text("#[derive(Clone)]");
        out.line();
    }
    out.text("pub struct ");
    out.text(row.name);
    out.text(" {");
    out.depth += 1;
    if (row.fields.count === 0) {
        out.line();
        out.text("pub empty: u8,");
    }
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        out.line();
        out.text("pub field");
        out.text(decimal(i));
        out.text(": ");
        printType(out, tree, tree.types.at(tree.types.item(row.fields, i)));
        out.text(",");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
    const release = row.release;
    if (release !== null) {
        out.line();
        out.text("impl tsonic_runtime::Release for ");
        out.text(row.name);
        out.text(" { fn release(mut self) ");
        block(out, tree, release);
        out.text(" }");
    }
}
