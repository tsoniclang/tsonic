import { is, type mut, type uint32 } from "@platform/core";
import { typeSpelling } from "./names.js";
import { enumStep } from "./step.js";
import { LoanEnum, type Enumeration } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import { printType } from "./types.js";
import type { Writer } from "./writer.js";

export function enumeration(out: mut<Writer>, tree: Tree, row: Enumeration | LoanEnum): void {
    if (is<LoanEnum>(row)) {
        out.text("#[allow(dead_code)]");
        out.line();
        out.text("#[derive(Clone, Copy)]");
        out.line();
    } else if (row.copies.allowed) {
        out.text(row.copies.bits ? "#[derive(Clone, Copy)]" : "#[derive(Clone)]");
        out.line();
    }
    const name = is<LoanEnum>(row) ? row.name : row.name;
    typeSpelling(out, name);
    out.text("pub enum ");
    out.text(name);
    out.text(" {");
    out.depth += 1;
    const arms = is<LoanEnum>(row) ? row.arms : row.arms;
    let recursive = false;
    for (let i: uint32 = 0; i < arms.count; i += 1) {
        const arm = tree.variants.at(tree.variants.item(arms, i));
        if (arm.recursive) recursive = true;
        out.line();
        if (!is<LoanEnum>(row)) out.text("#[allow(dead_code)] ");
        typeSpelling(out, arm.name);
        out.text(arm.name);
        out.text("(");
        printType(out, tree, arm.type);
        out.text("),");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
    if (is<LoanEnum>(row)) return;
    if (recursive) return enumStep(out, tree, row);
    if (row.releases) release(out, tree, row);
}

function release(out: mut<Writer>, tree: Tree, row: Enumeration): void {
    out.line();
    out.text(row.fails ? "impl tsonic_runtime::TryRelease for " : "impl tsonic_runtime::Release for ");
    out.text(row.name);
    if (row.fails) out.text(" { fn try_release(self) -> Result<(), tsonic_runtime::Failure> { match self {");
    else out.text(" { fn release(self) { match self {");
    out.depth += 1;
    for (let i: uint32 = 0; i < row.arms.count; i += 1) {
        const arm = tree.variants.at(tree.variants.item(row.arms, i));
        out.line();
        out.text("Self::");
        if (!is<LoanEnum>(row)) out.text("#[allow(dead_code)] ");
        typeSpelling(out, arm.name);
        out.text(arm.name);
        if (arm.fails) out.text("(item) => tsonic_runtime::TryRelease::try_release(item),");
        else if (row.fails && arm.release) out.text("(item) => { tsonic_runtime::Release::release(item); Ok(()) },");
        else if (row.fails) out.text("(_) => Ok(()),");
        else if (arm.release) out.text("(item) => tsonic_runtime::Release::release(item),");
        else out.text("(_) => {},");
    }
    out.depth -= 1;
    out.line();
    out.text("} } }");
}
