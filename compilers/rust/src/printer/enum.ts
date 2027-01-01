import { Authored } from "./files.js";
import { concat } from "../platform/format.js";
import { is, move, type mut, type uint32 } from "@platform/core";
import { endCall, endTail, ReleaseForm, releaseHeader, smallRelease } from "./release/header.js";
import { enumStep } from "./release/step.js";
import { LoanEnum, type Enumeration } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import { typeParameters, renderType } from "./types.js";
import { printExpression } from "./code.js";
import { remap } from "./condition.js";
import type { Writer } from "./writer.js";

// Rust derive infers a Copy bound on the domain of a borrowed application.
// Only the actual payload storage has to satisfy this operation.
function enumCopies(out: mut<Writer>, tree: Tree, row: Enumeration | LoanEnum, copy: boolean): void {
    const args = is<LoanEnum>(row) ? row.parameters : row.parameters;
    const arms = is<LoanEnum>(row) ? row.arms : row.arms;
    const name = is<LoanEnum>(row) ? row.name : row.name;
    const prefix = (is<LoanEnum>(row) ? row.lifetime : row.lifetime) ? "<'a" : "";
    const bits = is<LoanEnum>(row) || row.copies.bits;
    out.line();
    out.text("impl");
    out.text(typeParameters(tree, args, prefix, true));
    out.text(copy ? " Copy for " : " Clone for ");
    out.text(name);
    out.text(typeParameters(tree, args, prefix, false));
    let first = true;
    for (let i: uint32 = 0; i < arms.count; i += 1) {
        const arm = tree.variants.at(tree.variants.item(arms, i));
        if (arm.type.name !== "&" && arm.type.actuals !== null) {
            out.text(first ? " where " : ", ");
            renderType(out, tree, arm.type, true);
            out.text(bits ? ": Copy" : ": Clone");
            first = false;
        }
    }
    if (copy) {
        out.text(" {}");
    } else if (bits) {
        out.text(" { fn clone(&self) -> Self { *self } }");
    } else {
        out.text(" {");
        out.depth += 1;
        out.line();
        out.text("fn clone(&self) -> Self {");
        out.depth += 1;
        out.line();
        out.text("match self {");
        out.depth += 1;
        for (let i: uint32 = 0; i < arms.count; i += 1) {
            const arm = tree.variants.at(tree.variants.item(arms, i));
            const caseName = concat("Self::", arm.name);
            out.line();
            out.text(caseName);
            out.text("(value) => ");
            out.text(caseName);
            out.text("(Clone::clone(value)),");
        }
        for (let i: uint32 = 0; i < 3; i += 1) {
            out.depth -= 1;
            out.line();
            out.text("}");
        }
    }
}

export function enumeration(out: mut<Writer>, tree: Tree, row: Enumeration | LoanEnum): void {
    const name = is<LoanEnum>(row) ? row.name : row.name;
    const parameters = is<LoanEnum>(row) ? row.parameters : row.parameters;
    const copies = is<LoanEnum>(row) || row.copies.allowed;
    const bits = is<LoanEnum>(row) || row.copies.bits;
    if (parameters === null && copies) {
        out.text(bits ? "#[derive(Clone, Copy)]" : "#[derive(Clone)]");
        out.line();
    }
    out.text("pub enum ");
    out.text(name);
    const lifetime = is<LoanEnum>(row) ? row.lifetime : row.lifetime;
    out.text(typeParameters(tree, parameters, lifetime ? "<'a" : "", true));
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
        let site = new Authored(out.lineNumber, arm.name, true, false, true);
        site.union = name;
        out.parts.mark(move(site));
        out.text(arm.name);
        out.text("(");
        renderType(out, tree, arm.type, true);
        out.text("),");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
    if (parameters !== null && copies) {
        if (bits) {
            enumCopies(out, tree, row, true);
        }
        enumCopies(out, tree, row, false);
    }
    if (is<LoanEnum>(row)) {
        return;
    }
    views(out, tree, row);
    if (recursive) {
        return enumStep(out, tree, row);
    }
    if (row.releases) {
        release(out, tree, row);
    }
}

// The borrowed conversions of this enum that the program uses.
function views(out: mut<Writer>, tree: Tree, row: Enumeration): void {
    const path = concat("crate::tsonic_types::", row.name);
    let first = true;
    for (let i: uint32 = 0; i < tree.views.count(); i += 1) {
        const view = tree.views.row(i);
        if (view.source !== path) {
            continue;
        }
        out.line();
        if (first) {
            out.text(concat("impl", typeParameters(tree, row.parameters, "", true)));
            out.text(concat(" ", row.name));
            out.text(typeParameters(tree, row.parameters, row.lifetime ? "<'_" : "", false));
            out.text(" {");
            out.depth += 1;
            out.line();
            first = false;
        } else {
            out.line();
        }
        out.text(concat("pub fn ", concat(view.name, "(&self) -> ")));
        out.path(view.target);
        const shared = view.name === "view" ? row.parameters : null;
        out.text(typeParameters(tree, shared, view.lifetime ? "<'_" : "", false));
        out.text(" { ");
        remap(out, tree, view.arms, printExpression);
        out.text(" }");
    }
    if (!first) {
        out.depth -= 1;
        out.line();
        out.text("}");
    }
}

function release(out: mut<Writer>, tree: Tree, row: Enumeration): void {
    let form = new ReleaseForm(row.fails, row.executor, false, row.arms.count <= smallRelease);
    form.binders = typeParameters(tree, row.releaseParameters, "", true);
    const args = typeParameters(tree, row.parameters, row.lifetime ? "<'_" : "", false);
    releaseHeader(out, concat(row.name, args), form);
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
            endCall(out, arm.fails, arm.executor);
            out.text("item");
            endTail(out, arm.executor);
            out.text(lift ? "; Ok(()) }," : ",");
        }
    }
    out.depth -= 1;
    out.line();
    out.text("} } }");
    out.endExecutor();
}
