import { inferredInteger } from "./numbers.js";
import { Literal } from "../tree/literal.js";
import { patternInput } from "./condition.js";
import type { Block } from "../tree/block.js";
import type { Run } from "../tree/run.js";
import type { Branch, CheckedPayload } from "../tree/statement.js";
import {
    type Assign,
    type Attempt,
    type BindingPattern,
    type Decompose,
    Destroy,
    Evaluate,
    Return,
    type Grow,
    type Hold,
    Initialize,
    type Installed,
    type Remainder,
    Storage,
    type Store,
} from "../tree/statement.js";
import { endCall, endTail } from "./release/header.js";
import type { Id } from "@base/identity/id";
import {
    Address,
    Binary,
    type Expression,
    Field,
    Global,
    Instruction,
    Invoke,
    Load,
    Matches,
    Method,
    Minus,
    Negated,
    Optional,
    Variable,
    Part,
} from "../tree/expression.js";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import type { Binding } from "../tree/binding.js";
import type { Tree } from "../tree/tree.js";
import { inputType } from "./types.js";
import { assembledPart } from "./access.js";
import { expression, printExpression } from "./code.js";
import { binding, bindingAttributes, origin, pattern as variantPattern, unreadName, payloadBinding } from "./names.js";
import type { Writer } from "./writer.js";

function assign(out: mut<Writer>, tree: Tree, target: Id<Binding>, rhs: string | Id<Expression>): void {
    out.line();
    out.text(binding(tree, target));
    const manual = tree.bindings.at(target).manual;
    out.text(manual ? " = Some(" : " = ");
    if (is<string>(rhs)) {
        out.text(rhs);
    } else {
        expression(out, tree, rhs);
    }
    out.text(manual ? ");" : ";");
}

function gap(out: mut<Writer>, count: uint32, keep: boolean): void {
    if (count === 0) {
        return;
    }
    out.line();
    out.text(keep ? "ts0_skipped.extend(ts0_items.by_ref().take(" : "ts0_items.by_ref().take(");
    out.text(decimal(count));
    out.text(keep ? "));" : ").for_each(drop);");
}

function elements(out: mut<Writer>, tree: Tree, row: Decompose, rest: Remainder): void {
    const count = rest.count;
    const skipped = rest.skipped;
    const tail = rest.tail;
    if (count !== null) {
        assign(out, tree, count, "tsonic_runtime::list::count(ts0_source.len())");
    }
    if (skipped !== null) {
        out.line();
        out.text("let mut ts0_skipped = Vec::new();");
    }
    out.line();
    if (tail !== null && count !== null) {
        out.text("let mut ts0_items = ts0_source.drain(..ts0_source.len().min(");
        out.text(decimal(row.width));
        out.text("));");
    } else {
        out.text("let mut ts0_items = ts0_source.into_iter();");
    }
    for (let i: uint32 = 0; i < row.named.count; i += 1) {
        const target = tree.destinations.at(tree.destinations.item(row.named, i));
        gap(out, target.gap, skipped !== null);
        const next = target.next;
        if (next !== null) {
            assign(out, tree, target.target, next);
        } else if (target.optional) {
            assign(out, tree, target.target, target.flatten ? "ts0_items.next().flatten()" : "ts0_items.next()");
        } else {
            assign(out, tree, target.target, "ts0_items.next().unwrap()");
        }
    }
    gap(out, rest.gap, skipped !== null);
    out.line();
    if (tail === null && skipped !== null) {
        out.text("ts0_skipped.extend(ts0_items);");
    } else if (tail === null || count !== null) {
        out.text("drop(ts0_items);");
    }
    if (skipped !== null) {
        assign(out, tree, skipped, rest.fixed ? "ts0_skipped.try_into().ok().unwrap()" : "ts0_skipped");
    }
    if (tail !== null) {
        assign(out, tree, tail, count === null ? "ts0_items.collect()" : "ts0_source");
    }
}

// The author keeps the name of a part that nothing reads, because the name decides when the part ends.
function unreadParts(out: mut<Writer>, tree: Tree, row: Decompose): void {
    for (let i: uint32 = 0; i < row.named.count; i += 1) {
        const id = tree.destinations.at(tree.destinations.item(row.named, i)).target;
        if (unreadName(tree, id)) {
            out.text("#[allow(unused_variables)]");
            out.line();
            return;
        }
    }
}

function pattern(out: mut<Writer>, tree: Tree, row: Decompose, form: BindingPattern): void {
    if (form.declare) {
        unreadParts(out, tree, row);
        out.text("let ");
    }
    const structure = form.structure;
    if (structure === null) {
        out.text("[");
    } else {
        out.path(structure);
        out.text(" { ");
    }
    for (let i: uint32 = 0; i < row.named.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        const part = tree.destinations.at(tree.destinations.item(row.named, i));
        if (structure === null) {
            for (let slot: uint32 = 0; slot < part.gap; slot += 1) {
                out.text("_, ");
            }
        }
        if (structure !== null && part.field !== binding(tree, part.target)) {
            out.text(part.field);
            out.text(": ");
        }
        if (form.declare && tree.mutable(part.target)) {
            out.text("mut ");
        }
        origin(out, tree, part.target, form.declare, true);
        out.text(binding(tree, part.target));
    }
    const rest = row.rest;
    if (rest !== null && rest.fixed) {
        if (row.named.count !== 0 && !(form.whole && rest.gap === 0)) {
            out.text(", ");
        }
        for (let slot: uint32 = 0; slot < rest.gap; slot += 1) {
            out.text("_, ");
        }
        const tail = rest.tail;
        if (tail !== null) {
            origin(out, tree, tail, form.declare, true);
            out.text(binding(tree, tail));
            out.text(" @ ");
        }
        if (!form.whole) {
            out.text("..");
        }
    }
    out.text(structure === null ? "] = " : form.whole ? " } = " : ", .. } = ");
    expression(out, tree, row.owner);
    if (rest !== null && rest.fixed) {
        const tail = rest.tail;
        if (tail !== null) {
            out.text(";");
            out.line();
            out.text(tree.mutable(tail) ? "let mut " : "let ");
            out.text(binding(tree, tail));
            out.text(" = Vec::from(");
            out.text(binding(tree, tail));
            out.text(")");
        }
    }
}

export function decompose(out: mut<Writer>, tree: Tree, row: Decompose): void {
    const form = row.pattern;
    if (form !== null) {
        return pattern(out, tree, row, form);
    }
    const rest = row.rest;
    const drains = rest !== null && rest.tail !== null && rest.count !== null;
    out.text(drains ? "{ let mut ts0_source = " : "{ let ts0_source = ");
    expression(out, tree, row.owner);
    out.text(";");
    out.depth += 1;
    if (rest !== null) {
        elements(out, tree, row, rest);
    } else {
        for (let i: uint32 = 0; i < row.named.count; i += 1) {
            const target = tree.destinations.at(tree.destinations.item(row.named, i));
            assign(out, tree, target.target, concat("ts0_source.", target.field));
        }
    }
    out.depth -= 1;
    out.line();
    out.text("}");
}

// The projected write is required even when this branch leaves immediately.
export function setFlag(out: mut<Writer>, tree: Tree, row: Assign): void {
    out.text(binding(tree, row.target));
    out.text(" = ");
    expression(out, tree, row.value);
    out.text(";");
}

export function hold(out: mut<Writer>, tree: Tree, row: Hold): void {
    bindingAttributes(out, tree, row.target);
    if (row.authored) {
        origin(out, tree, row.target, true, true);
    }
    out.text(tree.mutable(row.target) ? "let mut " : "let ");
    out.text(binding(tree, row.target));
    const annotation = row.annotation;
    if (annotation !== null) {
        out.text(": ");
        inputType(out, tree, annotation);
    }
    out.text(" = ");
    const arm = row.variant;
    if (arm === null) {
        return expression(out, tree, row.value);
    }
    out.text("match &mut ");
    expression(out, tree, row.value);
    out.text(" { ");
    variantPattern(out, arm, true);
    out.text(" => ");
    out.text(arm.word);
    out.text(", _ => unreachable!() }");
}

function destroy(out: mut<Writer>, tree: Tree, row: Destroy): void {
    // A plain release can specialize to Copy. A scoped binding moves a place
    // and runs any native destructor here, including on a resumed exit.
    if (row.native) {
        out.text("{ let _released = ");
    } else {
        endCall(out, false, row.executor);
    }
    const value = tree.expressions.at(row.value);
    if (is<Part>(value) && tree.mixed(value.owner)) {
        assembledPart(out, tree, value);
    } else {
        expression(out, tree, row.value);
    }
    if (row.native) {
        out.text("; }");
    } else {
        endTail(out, row.executor);
    }
}

function storage(out: mut<Writer>, tree: Tree, row: Storage): void {
    const name = binding(tree, row.variable.name);
    const initial = row.initial;
    if (initial !== null) {
        origin(out, tree, row.variable.name, true, true);
    }
    out.text("let mut ");
    out.text(name);
    out.text(": Option<");
    inputType(out, tree, row.variable.type);
    out.text("> = ");
    if (initial !== null) {
        out.text("Some(");
        expression(out, tree, initial);
        out.text(")");
    } else if (row.input) {
        out.text("Some(");
        out.text(name);
        out.text(")");
    } else {
        out.text("None");
    }
}

export function initialize(out: mut<Writer>, tree: Tree, row: Storage | Destroy | Initialize): void {
    if (is<Storage>(row)) {
        storage(out, tree, row);
    } else if (is<Destroy>(row)) {
        destroy(out, tree, row);
    } else if (is<Initialize>(row)) {
        expression(out, tree, row.place);
        out.text(" = ");
        expression(out, tree, row.value);
    }
}

export function install(out: mut<Writer>, tree: Tree, row: Installed): void {
    if (!tree.mixed(row.part.owner)) {
        if (row.part.whole) {
            out.text(binding(tree, row.part.owner));
            out.text(".");
            out.text(row.part.name);
        } else {
            out.text(binding(tree, row.part.local));
        }
        out.text(" = ");
        return expression(out, tree, row.value);
    }
    out.text("{ let ts0_field = ");
    expression(out, tree, row.value);
    out.text("; match ");
    out.text(binding(tree, row.part.owner));
    out.text(" { Some(ref mut whole) => whole.");
    out.text(row.part.name);
    out.text(" = ts0_field, None => ");
    out.text(binding(tree, row.part.local));
    out.text(" = Some(ts0_field) } }");
}

export function store(out: mut<Writer>, tree: Tree, row: Store): void {
    const written = row.authored;
    if (written !== null) {
        origin(out, tree, written, false, true);
    }
    expression(out, tree, row.place);
    const value = tree.expressionAt(row.value);
    const place = tree.expressionAt(row.place);
    if (is<Binary>(value) && value.left.same(row.place) && is<Variable | Load | Field>(place)) {
        const op: borrow<string> = value.operator.text;
        if (op === "+" || op === "-" || op === "*") {
            out.text(" ");
            out.text(op);
            out.text("= ");
            const right = tree.expressionAt(value.right);
            const text = is<Literal>(right) ? inferredInteger(right) : null;
            if (text !== null) {
                return out.text(text);
            }
            expression(out, tree, value.right);
            return;
        }
    }
    out.text(" = ");
    expression(out, tree, row.value);
}

export function grow(out: mut<Writer>, tree: Tree, row: Grow): void {
    expression(out, tree, row.target);
    out.text(row.borrowed ? ".extend_from_slice(" : ".extend(");
    expression(out, tree, row.suffix);
    out.text(");");
}

export function tailUnit(out: mut<Writer>, tree: Tree, body: Block, position: uint32): boolean {
    const row = tree.statement(body, position);
    const next = tree.statement(body, position + 1);
    if (
        !is<Evaluate>(row) ||
        row.annotation !== null ||
        !is<Return>(next) ||
        next.value !== null ||
        !next.success ||
        next.failure
    ) {
        return false;
    }
    const call = tree.expressionAt(row.value);
    if (!is<Invoke>(call) || !call.unit || !call.fails) {
        return false;
    }
    const last = tree.statementPosition(body, position + 1);
    if (
        tree.notes.lookup(tree.statementPosition(body, position), 2) !== null ||
        tree.notes.lookup(last, 1) !== null ||
        tree.notes.lookup(last, 2) !== null
    ) {
        return false;
    }
    printExpression(out, tree, row.value, false);
    return true;
}

export function evaluate(out: mut<Writer>, tree: Tree, row: Evaluate): void {
    const value = tree.expressionAt(row.value);
    const type = row.annotation;
    if (type !== null) {
        out.text("let _: ");
        inputType(out, tree, type);
        out.text(" = ");
        return expression(out, tree, row.value);
    }
    if (is<Optional>(value) && value.value === null) {
        out.text("()");
        return;
    }
    if (is<Variable>(value)) {
        out.text("{ let _ts0_discard = ");
        expression(out, tree, row.value);
        out.text("; }");
        return;
    }
    if (
        row.mustUse ||
        is<Address | Load | Negated | Minus | Method | Global | Binary>(value) ||
        (is<Instruction>(value) && value.mustUse())
    ) {
        out.text("let _ = ");
    }
    expression(out, tree, row.value);
}

function scrutinee(out: mut<Writer>, tree: Tree, value: Id<Expression>): void {
    const subject = tree.expressionAt(value);
    if (!is<Load>(subject) || !subject.safe) {
        return expression(out, tree, value);
    }
    out.text("*");
    expression(out, tree, subject.pointer);
}

export function testedPattern(out: mut<Writer>, tree: Tree, id: Id<Expression>): boolean {
    const test = tree.expressionAt(id);
    if (is<Matches>(test)) {
        const tags = test.tags;
        if (is<boolean>(tags) || tags.count !== 1 || tree.tags.at(tree.tags.item(tags, 0)).path === "") {
            return false;
        }
        out.text("if let ");
        variantPattern(out, tree.tags.at(tree.tags.item(tags, 0)), false);
        out.text(" = ");
        scrutinee(out, tree, test.value);
    } else if (is<Method>(test)) {
        if (test.name !== "is_none" && test.name !== "is_some") {
            return false;
        }
        out.text(test.name === "is_none" ? "if let None = " : "if let Some(_) = ");
        scrutinee(out, tree, test.value);
    } else {
        return false;
    }
    out.text(" ");
    return true;
}

export function collecting(out: mut<Writer>, tree: Tree, row: Attempt): void {
    out.path("tsonic_runtime::remember");
    out.text("(&mut cleanup, ");
    if (!row.hook) {
        endCall(out, true, row.executor);
    }
    expression(out, tree, row.value);
    if (!row.hook) {
        endTail(out, row.executor);
    }
    out.text(")");
}

export function payloadPair(
    out: mut<Writer>,
    tree: Tree,
    row: Branch,
    first: CheckedPayload,
    second: CheckedPayload,
): void {
    if (row.guard) {
        out.text("let ");
        out.text(binding(tree, second.name));
        out.text(" = ");
    }
    out.text("match ");
    const subject = patternInput(out, tree, first.value, first.byReference);
    scrutinee(out, tree, subject);
    out.text(" {");
    out.depth += 1;
    const blocks = out.blocks;
    out.line();
    payloadBinding(out, tree, first);
    out.text(" => ");
    blocks.block(out, tree, first.taken ? row.yes : row.no);
    out.line();
    payloadBinding(out, tree, second);
    out.text(" => ");
    if (row.guard) {
        out.text(binding(tree, second.name));
        out.text(",");
    } else {
        blocks.block(out, tree, second.taken ? row.yes : row.no);
    }
    out.depth -= 1;
    out.line();
    out.text(row.guard ? "};" : "}");
}

export function payloadPattern(out: mut<Writer>, tree: Tree, row: CheckedPayload, guard: boolean): void {
    out.text(guard ? "let " : "if let ");
    payloadBinding(out, tree, row);
    out.text(" = ");
    const subject = patternInput(out, tree, row.value, row.byReference);
    scrutinee(out, tree, subject);
}

export function presentPattern(out: mut<Writer>, tree: Tree, names: Run<Binding>): void {
    out.text("if let ");
    for (let side: uint32 = 0; side < 2; side += 1) {
        if (side === 1) {
            out.text(" = ");
        }
        if (names.count > 1) {
            out.text("(");
        }
        for (let i: uint32 = 0; i < names.count; i += 1) {
            if (i !== 0) {
                out.text(", ");
            }
            out.text(side === 0 ? "Some(" : "&");
            out.text(binding(tree, tree.bindings.item(names, i)));
            if (side === 0) {
                out.text(")");
            }
        }
        if (names.count > 1) {
            out.text(")");
        }
    }
    out.text(" ");
}
