import type { Block } from "../tree/block.js";
import { Branch, Group } from "../tree/statement.js";
import { Literal } from "../tree/literal.js";
import { is } from "@platform/core";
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

function alone(tree: Tree, body: Block): boolean {
    if (body.count !== 1) {
        return false;
    }
    const at = tree.statementPosition(body, 0);
    return tree.notes.lookup(at, 1) === null && tree.notes.lookup(at, 2) === null;
}

export function singleGroup(tree: Tree, body: Block): Block | null {
    if (!alone(tree, body)) {
        return null;
    }
    const row = tree.statement(body, 0);
    return is<Group>(row) ? row.body : null;
}

export function alternative(tree: Tree, body: Block): Branch | null {
    if (!alone(tree, body)) {
        return null;
    }
    const row = tree.statement(body, 0);
    if (!is<Branch>(row) || row.guard || is<Literal>(tree.expressionAt(row.test))) {
        return null;
    }
    return row;
}
