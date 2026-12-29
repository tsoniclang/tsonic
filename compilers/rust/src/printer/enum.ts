import { concat } from "../platform/format.js";
import { is, type mut, type uint32 } from "@platform/core";
import { typeSpelling } from "./names.js";
import { endCall, endTail, releaseHeader } from "./release/header.js";
import { enumStep } from "./release/step.js";
import { LoanEnum, type Enumeration } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import { renderType, printType } from "./types.js";
import type { Writer } from "./writer.js";

export function enumeration(out: mut<Writer>, tree: Tree, row: Enumeration | LoanEnum): void {
    const name = is<LoanEnum>(row) ? row.name : row.name;
    if (tree.usage.privateTypes && !tree.usage.names(concat("crate::tsonic_types::", name))) {
        return;
    }
    if (is<LoanEnum>(row)) {
        out.text("#[allow(dead_code)]");
        out.line();
        out.text("#[derive(Clone, Copy)]");
        out.line();
    } else if (row.copies.allowed) {
        out.text(row.copies.bits ? "#[derive(Clone, Copy)]" : "#[derive(Clone)]");
        out.line();
    }
    typeSpelling(out, name);
    out.text("pub enum ");
    out.text(name);
    if (is<LoanEnum>(row) ? row.lifetime : row.lifetime) {
        out.text("<'a>");
    }
    out.text(" {");
    out.depth += 1;
    const arms = is<LoanEnum>(row) ? row.arms : row.arms;
    let recursive = false;
    for (let i: uint32 = 0; i < arms.count; i += 1) {
        const arm = tree.variants.at(tree.variants.item(arms, i));
        if (arm.recursive) {
            recursive = true;
        }
        out.line();
        if (!is<LoanEnum>(row)) {
            out.text("#[allow(dead_code)] ");
        }
        typeSpelling(out, arm.name);
        out.text(arm.name);
        out.text("(");
        renderType(out, tree, arm.type, true);
        out.text("),");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
    if (is<LoanEnum>(row)) {
        return;
    }
    if (recursive) {
        return enumStep(out, tree, row);
    }
    if (row.releases) {
        release(out, tree, row);
    }
}

function release(out: mut<Writer>, tree: Tree, row: Enumeration): void {
    releaseHeader(out, row.name, row.fails, row.executor, false);
    out.text(" match self {");
    out.depth += 1;
    for (let i: uint32 = 0; i < row.arms.count; i += 1) {
        const arm = tree.variants.at(tree.variants.item(row.arms, i));
        out.line();
        out.text("Self::");
        out.text(arm.name);
        if (!arm.release) {
            out.text(row.fails ? "(_) => Ok(())," : "(_) => {},");
        } else {
            const lift = row.fails && !arm.fails;
            out.text(lift ? "(item) => { " : "(item) => ");
            out.text(endCall(arm.fails, arm.executor));
            out.text("item");
            endTail(out, arm.executor);
            out.text(lift ? "; Ok(()) }," : ",");
        }
    }
    out.depth -= 1;
    out.line();
    out.text("} } }");
}
