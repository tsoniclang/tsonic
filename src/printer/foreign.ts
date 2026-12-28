import type { mut, uint32 } from "@platform/core";
import { decimal } from "../platform/format.js";
import type { Foreign } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import { printType } from "./types.js";
import { quote } from "./words.js";
import type { Writer } from "./writer.js";

export function nativePath(out: mut<Writer>, tree: Tree, row: Foreign): void {
    out.text(row.target.path);
    const actuals = row.target.actuals;
    if (actuals.count === 0) return;
    out.text("::<");
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        if (i !== 0) out.text(", ");
        printType(out, tree, tree.types.at(tree.types.item(actuals, i)));
    }
    out.text(">");
}

function parameters(out: mut<Writer>, count: uint32, pattern: boolean): void {
    out.text("(");
    for (let i: uint32 = 0; i < count; i += 1) {
        if (i !== 0) out.text(", ");
        out.text("input");
        out.text(decimal(i));
    }
    out.text(pattern && count === 1 ? ",)" : ")");
}

// The match scrutinee has already evaluated the conversions. Its
// temporaries stay live to the end of the selected call.
export function acknowledgedCall(out: mut<Writer>, tree: Tree, row: Foreign): void {
    const premise = row.premise;
    if (premise === null) return;
    const count = row.inputs.count;
    if (count !== 0) {
        out.text(" { ");
        parameters(out, count, true);
        out.text(" => ");
    }
    out.text("// SAFETY: source caller acknowledges ");
    quote(out, premise);
    out.line();
    out.text("unsafe { ");
    nativePath(out, tree, row);
    parameters(out, count, false);
    out.text(count === 0 ? " }" : " } }");
}
