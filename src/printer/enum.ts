import type { mut, uint32 } from "@platform/core";
import type { Tag } from "../tree/expression.js";
import type { Enumeration } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import { printType } from "./types.js";
import type { Writer } from "./writer.js";

export function enumeration(out: mut<Writer>, tree: Tree, row: Enumeration): void {
    if (row.copies) {
        out.text("#[derive(Clone)]");
        out.line();
    }
    out.text("pub enum ");
    out.text(row.name);
    out.text(" {");
    out.depth += 1;
    for (let i: uint32 = 0; i < row.arms.count; i += 1) {
        const arm = tree.variants.at(tree.variants.item(row.arms, i));
        out.line();
        out.text(arm.name);
        out.text("(");
        printType(out, tree, arm.type);
        out.text("),");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
    if (row.releases) release(out, tree, row);
}

export function pattern(out: mut<Writer>, tag: Tag, bind: boolean): void {
    if (tag.path === "") {
        out.text("None");
        return;
    }
    if (tag.optional) out.text("Some(");
    out.text(tag.path);
    out.text(bind ? "(payload)" : "(_)");
    if (tag.optional) out.text(")");
}

function release(out: mut<Writer>, tree: Tree, row: Enumeration): void {
    out.line();
    out.text("impl ");
    out.text(row.name);
    out.text(" { pub fn release(self) { match self {");
    out.depth += 1;
    for (let i: uint32 = 0; i < row.arms.count; i += 1) {
        const arm = tree.variants.at(tree.variants.item(row.arms, i));
        out.line();
        out.text("Self::");
        out.text(arm.name);
        const depth = arm.depth;
        if (depth === null) out.text("(_) => {},");
        else {
            out.text("(item) => { ");
            for (let n: uint32 = 0; n < depth; n += 1) out.text("for item in item.into_iter().rev() { ");
            out.text("item.release();");
            for (let n: uint32 = 0; n < depth; n += 1) out.text(" }");
            out.text(" },");
        }
    }
    out.depth -= 1;
    out.line();
    out.text("} } }");
}
