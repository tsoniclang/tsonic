import type { Id } from "@base/identity/id";
import type { mut } from "@platform/core";
import type { Expression, IfValue } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

type Print = (out: mut<Writer>, tree: Tree, id: Id<Expression>, propagate: boolean) => void;

export function conditional(out: mut<Writer>, tree: Tree, row: IfValue, propagate: boolean, render: Print): void {
    const yes = row.yes;
    if (yes === null) {
        out.text("match ");
        render(out, tree, row.test, true);
        out.text(row.keepOption ? " { value @ Some(_) => " : " { Some(value) => ");
        const present = row.present;
        if (present !== null) {
            out.text("{ ");
            const blocks = out.blocks;
            blocks.sequence(out, tree, present);
        }
        const applied = row.applied;
        if (applied === null) {
            out.text("value");
        } else {
            render(out, tree, applied, propagate);
        }
        if (present !== null) {
            out.text(" }");
        }
        out.text(", None => ");
    } else {
        out.text("if ");
        render(out, tree, row.test, true);
        out.text(" { ");
        render(out, tree, yes, propagate);
        out.text(" } else { ");
    }
    render(out, tree, row.no, propagate);
    out.text(" }");
    return;
}
