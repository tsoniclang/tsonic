import { type Remap, Load } from "../tree/expression.js";
import { pattern, openVariant, closeVariant, payloadBinding } from "./names.js";
import type { Block } from "../tree/block.js";
import { Branch, Group } from "../tree/statement.js";
import { Literal } from "../tree/literal.js";
import { is, type uint32 } from "@platform/core";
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
        const payload = tree.checkedPayload(row.test);
        if (payload !== null) {
            out.text(payload.byReference ? "match &" : "match ");
            render(out, tree, payload.value, true);
            out.text(" {");
            out.depth += 1;
            out.line();
            payloadBinding(out, tree, payload);
            out.text(" => ");
            render(out, tree, payload.taken ? yes : row.no, propagate);
            out.text(",");
            out.line();
            const other = tree.otherPayload(row.test);
            if (other === null) {
                out.text("_");
            } else {
                payloadBinding(out, tree, other);
            }
            out.text(" => ");
            render(out, tree, payload.taken ? row.no : yes, propagate);
            out.text(",");
            out.depth -= 1;
            out.line();
            return out.text("}");
        }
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

export function remap(out: mut<Writer>, tree: Tree, row: Remap, render: Print): void {
    const input = tree.expressionAt(row.value);
    if (row.reference && is<Load>(input) && input.safe) {
        out.text("match ");
        render(out, tree, input.pointer, true);
    } else {
        out.text(row.reference ? "match &" : "match ");
        render(out, tree, row.value, true);
    }
    out.text(" {");
    const group = out.parts.begin(out.depth, " ");
    for (let i: uint32 = 0; i < row.mappings.count; i += 1) {
        if (i !== 0) {
            out.parts.separator();
        }
        const mapping = tree.mappings.at(tree.mappings.item(row.mappings, i));
        pattern(out, mapping.source, true);
        out.text(" => ");
        if (mapping.target.path === "") {
            out.text("None");
        } else if (mapping.source.path === "") {
            out.path(mapping.target.path);
        } else {
            openVariant(out, mapping.target);
            const action = mapping.action;
            if (action === "clone" || action === "read") {
                out.text("(*payload).clone()");
            } else if (action === "rebox") {
                out.path("tsonic_runtime::Block::new");
                out.text("((*payload).clone())");
            } else if (action === "object" || action === "block") {
                out.text("&**payload");
            } else if (action === "same" || action === "address") {
                out.text("payload");
            } else if (action === "scalar") {
                out.text("*payload");
            } else {
                out.path(action);
                out.text("::Object(&**payload)");
            }
            closeVariant(out, mapping.target);
        }
    }
    if (row.partial) {
        if (row.mappings.count !== 0) {
            out.parts.separator();
        }
        out.text('_ => unreachable!("excluded union arm")');
    }
    out.parts.end(group, ", ", ",");
    out.text("}");
}
