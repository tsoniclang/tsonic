import { concat } from "../platform/format.js";
import { TextIndex } from "@base/text/text-index";
import {
    Extract,
    Payload,
    UnionView,
    Address,
    Cloned,
    Invoke,
    Method,
    Optional,
    Remap,
    TailValue,
    Load,
    Binary,
    Field,
    Variable,
    Truth,
    Negated,
} from "../tree/expression.js";
import { binding, pattern, openVariant, closeVariant, payloadBinding } from "./names.js";
import type { Block } from "../tree/block.js";
import {
    type CheckedPayload,
    Branch,
    Group,
    type ConditionChain,
    type Hold,
    type Statement,
} from "../tree/statement.js";
import { Literal } from "../tree/literal.js";
import { is, type uint32 } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { mut } from "@platform/core";
import { type Expression, IfValue } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

type Print = (out: mut<Writer>, tree: Tree, id: Id<Expression>, propagate: boolean) => void;

export function patternInput(out: mut<Writer>, tree: Tree, value: Id<Expression>, reference: boolean): Id<Expression> {
    if (!reference) {
        return value;
    }
    const subject = tree.expressionAt(value);
    if (is<Load>(subject) && subject.safe) {
        return subject.pointer;
    }
    out.text("&");
    return value;
}

// A closure can read the selected field. A block or call may also have
// an exit belonging to the surrounding function, so keep those in a match.
export function optionalPredicate(tree: Tree, row: IfValue): Id<Expression> | null {
    const yes = row.yes;
    const payload = tree.checkedPayload(row.test);
    if (yes === null || payload === null || tree.otherPayload(row.test) !== null || tree.chain(row.test) !== null) {
        return null;
    }
    const present = payload.taken ? yes : row.no;
    const absent = payload.taken ? row.no : yes;
    if (payload.tag !== null || !tree.reference(payload.name)) {
        return null;
    }
    const fallback = constantBoolean(tree, absent);
    if (fallback === null || fallback) {
        return null;
    }
    const field = tree.expressionAt(present);
    if (!is<Field>(field) || field.storage !== "direct") {
        return null;
    }
    const base = tree.expressionAt(field.object);
    const name = is<Load>(base) && base.safe ? tree.expressionAt(base.pointer) : base;
    if (!is<Variable>(name) || !name.name.same(payload.name)) {
        return null;
    }
    const subject = tree.expressionAt(payload.value);
    const place = is<Load>(subject) && subject.safe ? subject.pointer : payload.value;
    const receiver = tree.expressionAt(place);
    return is<Variable>(receiver) || is<Field>(receiver) ? place : null;
}

// Only expression forms with no exit from the enclosing routine can
// be evaluated in an or_else closure. A failing operand also rules it out.
function localFallback(tree: Tree, id: Id<Expression>): boolean {
    const row = tree.expressionAt(id);
    if (is<Variable>(row)) {
        const slot = tree.bindings.at(row.name);
        return !row.take && !row.write && !slot.manual && !slot.redirected && slot.capture === null;
    }
    if (is<Field>(row)) {
        return row.storage === "direct" && localFallback(tree, row.object);
    }
    if (is<Load>(row)) {
        return row.safe && localFallback(tree, row.pointer);
    }
    if (is<Address>(row)) {
        return !row.mutable && localFallback(tree, row.place);
    }
    if (is<Cloned>(row)) {
        return localFallback(tree, row.value);
    }
    if (is<Method>(row)) {
        return localFallback(tree, row.value);
    }
    if (is<Optional>(row)) {
        const value = row.value;
        return value === null || localFallback(tree, value);
    }
    if (is<Invoke>(row) && !row.fails) {
        for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
            if (!localFallback(tree, tree.expressions.item(row.inputs, i))) {
                return false;
            }
        }
        return true;
    }
    return tree.quiet(id);
}

function consecutive(tree: Tree, first: CheckedPayload, next: CheckedPayload): boolean {
    if (first.byReference !== next.byReference || tree.reference(first.name) !== tree.reference(next.name)) {
        return false;
    }
    const leftInput = tree.expressionAt(first.value);
    const rightInput = tree.expressionAt(next.value);
    const left = is<Load>(leftInput) && leftInput.safe ? tree.expressionAt(leftInput.pointer) : leftInput;
    const right = is<Load>(rightInput) && rightInput.safe ? tree.expressionAt(rightInput.pointer) : rightInput;
    if (is<Load>(leftInput) !== is<Load>(rightInput)) {
        return false;
    }
    if (
        !is<Variable>(left) ||
        !is<Variable>(right) ||
        !left.name.same(right.name) ||
        left.take ||
        left.write ||
        right.take ||
        right.write
    ) {
        return false;
    }
    const slot = tree.bindings.at(left.name);
    return !slot.manual && slot.capture === null && !slot.redirected && !tree.mixed(left.name);
}

function matchArm(out: mut<Writer>, tree: Tree, value: Id<Expression>, propagate: boolean, render: Print): void {
    out.text(" =>");
    const item = tree.expressionAt(value);
    if (is<TailValue>(item)) {
        out.text(" ");
        render(out, tree, value, propagate);
        return;
    }
    if (is<IfValue>(item)) {
        out.text(" ");
        render(out, tree, value, propagate);
        return out.text(",");
    }
    const group = out.parts.arm(out.depth);
    render(out, tree, value, propagate);
    out.parts.endArm(group);
}

function constantBoolean(tree: Tree, id: Id<Expression>): boolean | null {
    const row = tree.expressionAt(id);
    if (is<Truth>(row)) {
        return row.value;
    }
    return is<Literal>(row) && row.type.name === "bool" ? row.bits.word3 !== 0 : null;
}

// A match guard stays in the enclosing routine, including any propagated failure.
// Its binding is immutable until the guard has succeeded, so never move an owner here.
function guardedPredicate(out: mut<Writer>, tree: Tree, row: IfValue, propagate: boolean, render: Print): boolean {
    const payload = tree.checkedPayload(row.test);
    const yes = row.yes;
    if (payload === null || yes === null || !tree.reference(payload.name) || tree.otherPayload(row.test) !== null) {
        return false;
    }
    const fallback = constantBoolean(tree, payload.taken ? row.no : yes);
    if (fallback === null) {
        return false;
    }
    const value = payload.taken ? yes : row.no;
    const guard = tree.expressionAt(value);
    out.text(fallback ? "!matches!(" : "matches!(");
    const group = out.parts.begin(out.depth, "");
    const subject = patternInput(out, tree, payload.value, payload.byReference);
    render(out, tree, subject, true);
    out.parts.separator();
    payloadBinding(out, tree, payload);
    out.text(" if ");
    if (fallback && is<Negated>(guard)) {
        render(out, tree, guard.value, propagate);
    } else if (fallback) {
        out.text("!(");
        render(out, tree, value, propagate);
        out.text(")");
    } else {
        render(out, tree, value, propagate);
    }
    out.parts.end(group, "", "");
    out.text(")");
    return true;
}

function payloadMatch(out: mut<Writer>, tree: Tree, row: IfValue, propagate: boolean, render: Print): void {
    const first = tree.checkedPayload(row.test);
    const yes = row.yes;
    if (first === null || yes === null) {
        return;
    }
    out.text("match ");
    const subject = patternInput(out, tree, first.value, first.byReference);
    render(out, tree, subject, true);
    out.text(" {");
    out.depth += 1;
    out.line();
    payloadBinding(out, tree, first);
    matchArm(out, tree, first.taken ? yes : row.no, propagate, render);
    out.line();
    let absent = first.taken ? row.no : yes;
    const other = tree.otherPayload(row.test);
    const initial = first.tag;
    if (other !== null) {
        payloadBinding(out, tree, other);
    } else if (initial === null) {
        out.text("None");
    } else {
        if (is<IfValue>(tree.expressionAt(absent))) {
            let seen = new TextIndex(0xffff_fff0);
            seen.intern(initial.path);
            while (true) {
                const choice = tree.expressionAt(absent);
                if (
                    !is<IfValue>(choice) ||
                    tree.chain(choice.test) !== null ||
                    tree.otherPayload(choice.test) !== null
                ) {
                    break;
                }
                const next = tree.checkedPayload(choice.test);
                const selected = choice.yes;
                if (next === null || selected === null || !consecutive(tree, first, next)) {
                    break;
                }
                const tag = next.tag;
                if (tag === null || tag.optional !== initial.optional || seen.lookup(tag.path) !== null) {
                    break;
                }
                seen.intern(tag.path);
                payloadBinding(out, tree, next);
                matchArm(out, tree, next.taken ? selected : choice.no, propagate, render);
                out.line();
                absent = next.taken ? choice.no : selected;
            }
        }
        out.text("_");
    }
    matchArm(out, tree, absent, propagate, render);
    out.depth -= 1;
    out.line();
    out.text("}");
}

export function liveBranch(tree: Tree, sample: Hold, next: Statement): Branch | null {
    if (
        !is<Branch>(next) ||
        next.guard ||
        next.present !== null ||
        sample.authored ||
        sample.annotation !== null ||
        sample.variant !== null ||
        !tree.liveFlag(sample.target) ||
        tree.reads(sample.target) !== 1
    ) {
        return null;
    }
    const flag = tree.expressionAt(sample.value);
    const test = tree.expressionAt(next.test);
    if (!is<Variable>(flag) || !tree.liveFlag(flag.name) || !is<Variable>(test) || !test.name.same(sample.target)) {
        return null;
    }
    return new Branch(sample.value, next.yes, next.no);
}

export function conditional(out: mut<Writer>, tree: Tree, row: IfValue, propagate: boolean, render: Print): void {
    const yes = row.yes;
    if (yes === null) {
        if (row.keepOption && row.present === null && row.applied === null && localFallback(tree, row.no)) {
            const receiver = tree.expressionAt(row.test);
            const plain = is<Variable | Field | Invoke | Method | Cloned>(receiver);
            if (!plain) {
                out.text("(");
            }
            render(out, tree, row.test, true);
            if (!plain) {
                out.text(")");
            }
            out.text(is<Variable>(tree.expressionAt(row.no)) ? ".or(" : ".or_else(|| ");
            render(out, tree, row.no, false);
            return out.text(")");
        }
        out.text("match ");
        render(out, tree, row.test, true);
        out.text(" {");
        out.depth += 1;
        out.line();
        out.text(row.keepOption ? "value @ Some(_) => " : "Some(value) => ");
        const present = row.present;
        if (present !== null) {
            out.text("{");
            out.depth += 1;
            out.line();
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
            out.depth -= 1;
            out.line();
            out.text("}");
        } else {
            out.text(",");
        }
        out.line();
        out.text("None");
        matchArm(out, tree, row.no, propagate, render);
        out.depth -= 1;
        out.line();
        return out.text("}");
    } else {
        const chain = tree.chain(row.test);
        if (chain !== null) {
            chainTest(out, tree, chain, render);
            out.text("{");
            out.depth += 1;
            out.line();
            render(out, tree, chain.taken ? yes : row.no, propagate);
            out.depth -= 1;
            out.line();
            out.text("} else {");
            out.depth += 1;
            out.line();
            render(out, tree, chain.taken ? row.no : yes, propagate);
            out.depth -= 1;
            out.line();
            return out.text("}");
        }
        const payload = tree.checkedPayload(row.test);
        if (payload !== null) {
            const present = payload.taken ? yes : row.no;
            const receiver = optionalPredicate(tree, row);
            if (receiver !== null) {
                render(out, tree, receiver, true);
                out.text(".as_ref().is_some_and(|");
                out.text(binding(tree, payload.name));
                out.text("| ");
                render(out, tree, present, propagate);
                return out.text(")");
            }
            if (guardedPredicate(out, tree, row, propagate, render)) {
                return;
            }
            return payloadMatch(out, tree, row, propagate, render);
        }
        out.text("if ");
        render(out, tree, row.test, true);
        out.text(" {");
        const group = out.parts.alternatives(out.depth);
        render(out, tree, yes, propagate);
        out.parts.otherwise();
        render(out, tree, row.no, propagate);
        out.parts.end(group, " ", "");
        out.text("}");
    }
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
    if (
        !is<Branch>(row) ||
        row.guard ||
        tree.otherPayload(row.test) !== null ||
        is<Literal>(tree.expressionAt(row.test))
    ) {
        return null;
    }
    return row;
}

// The arms of one union as those of another.
export function mapped(out: mut<Writer>, tree: Tree, row: Remap | UnionView, render: Print): void {
    if (is<Remap>(row)) {
        remap(out, tree, row, render);
    } else {
        unionView(out, tree, row, render);
    }
}

// A reference and a safe place take the method directly, because Rust borrows the receiver of a call.
function unionView(out: mut<Writer>, tree: Tree, row: UnionView, render: Print): void {
    const place = tree.expressionAt(row.arms.value);
    const subject = is<Load>(place) && place.safe ? place.pointer : row.arms.value;
    const grouped = is<Load | Address | Remap | Extract | Payload>(tree.expressionAt(subject));
    if (grouped) {
        out.text("(");
    }
    render(out, tree, subject, true);
    if (grouped) {
        out.text(")");
    }
    if (row.optional) {
        out.text(".as_ref().map(");
        out.path(row.source);
        out.text("::");
        out.text(row.method);
        out.text(")");
        return;
    }
    out.text(".");
    out.text(row.method);
    out.text("()");
}

export function remap(out: mut<Writer>, tree: Tree, row: Remap, render: Print): void {
    out.text("match ");
    const value = patternInput(out, tree, row.value, row.reference);
    render(out, tree, value, true);
    out.text(" {");
    const group = out.parts.arms(out.depth);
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
            const word = mapping.source.word;
            const action = mapping.action;
            if (action === "clone" || action === "read") {
                out.text(concat("(*", concat(word, ").clone()")));
            } else if (action === "rebox") {
                out.path("tsonic_runtime::Block::new");
                out.text(concat("((*", concat(word, ").clone())")));
            } else if (action === "object" || action === "block") {
                out.text(concat("&**", word));
            } else if (action === "same" || action === "address") {
                out.text(word);
            } else if (action === "scalar") {
                out.text(concat("*", word));
            } else {
                out.path(action);
                out.text(concat("::Object(&**", concat(word, ")")));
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

function exportsOf(out: mut<Writer>, tree: Tree, chain: ConditionChain): void {
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < chain.terms.count; i += 1) {
        if (tree.terms.at(tree.terms.item(chain.terms, i)).uses !== 0) {
            count += 1;
        }
    }
    if (count > 1) {
        out.text("(");
    }
    let first = true;
    for (let i: uint32 = 0; i < chain.terms.count; i += 1) {
        const term = tree.terms.at(tree.terms.item(chain.terms, i));
        const payload = term.payload;
        if (term.uses !== 0 && payload !== null) {
            if (!first) {
                out.text(", ");
            }
            out.text(binding(tree, payload.name));
            first = false;
        }
    }
    if (count > 1) {
        out.text(")");
    }
}

function chainTest(out: mut<Writer>, tree: Tree, chain: ConditionChain, render: Print): void {
    out.text("if ");
    const groupId = out.parts.begin(out.depth, null);
    for (let i: uint32 = 0; i < chain.terms.count; i += 1) {
        if (i !== 0) {
            out.parts.infix("&&");
        }
        const term = tree.terms.at(tree.terms.item(chain.terms, i));
        const payload = term.payload;
        if (payload !== null) {
            out.text("let ");
            payloadBinding(out, tree, payload);
            out.text(" = ");
            const subject = patternInput(out, tree, payload.value, payload.byReference);
            render(out, tree, subject, true);
        } else {
            const test = tree.expressionAt(term.test);
            const group = !term.taken || (is<Binary>(test) && test.operator.text === "||");
            if (group) {
                out.text(term.taken ? "(" : "!(");
            }
            render(out, tree, term.test, true);
            if (group) {
                out.text(")");
            }
        }
    }
    out.parts.end(groupId, " ", "");
}

export function chainBranch(out: mut<Writer>, tree: Tree, row: Branch, render: Print): boolean {
    const chain = tree.chain(row.test);
    if (chain === null) {
        return false;
    }
    const chosen = chain.taken ? row.yes : row.no;
    const other = chain.taken ? row.no : row.yes;
    const blocks = out.blocks;
    if (row.guard && chosen.count === 0) {
        out.text("let ");
        exportsOf(out, tree, chain);
        out.text(" = ");
        chainTest(out, tree, chain, render);
        out.text("{");
        out.depth += 1;
        out.line();
        exportsOf(out, tree, chain);
        out.depth -= 1;
        out.line();
        out.text("} else ");
        blocks.block(out, tree, other);
        out.text(";");
    } else {
        chainTest(out, tree, chain, render);
        blocks.block(out, tree, chosen);
        if (other.count !== 0) {
            out.text(" else ");
            blocks.block(out, tree, other);
        }
    }
    return true;
}

type Operand = (out: mut<Writer>, tree: Tree, id: Id<Expression>, level: uint32) => void;

function term(out: mut<Writer>, tree: Tree, id: Id<Expression>, operator: string, render: Operand): void {
    const row = tree.expressionAt(id);
    if (is<Binary>(row) && !row.operator.method && row.operator.text === operator) {
        term(out, tree, row.left, operator, render);
        out.parts.infix(operator);
        term(out, tree, row.right, operator, render);
    } else {
        render(out, tree, id, 2);
    }
}

export function logical(out: mut<Writer>, tree: Tree, row: Binary, render: Operand): void {
    const group = out.parts.begin(out.depth, null);
    term(out, tree, row.left, row.operator.text, render);
    out.parts.infix(row.operator.text);
    term(out, tree, row.right, row.operator.text, render);
    out.parts.end(group, "", null);
}
