import type { Attempt } from "../tree/statement.js";
import { endCall, endTail } from "./release/header.js";
import type { Id } from "@base/identity/id";
import { Load, Matches, Method, Variable, type Expression } from "../tree/expression.js";
import { is, type mut, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import type { Binding } from "../tree/binding.js";
import type { Assign, Evaluate, BindingPattern, Decompose, Remainder, Grow, Store } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { Storage, Destroy, Initialize, FilledObject, Installed, type Hold } from "../tree/statement.js";
import { printType } from "./types.js";
import { rawPlace } from "./access.js";
import { expression, plain } from "./code.js";
import { binding, pattern as variantPattern } from "./names.js";
import type { Writer } from "./writer.js";

function assign(out: mut<Writer>, tree: Tree, target: Id<Binding>, rhs: string | Id<Expression>): void {
    out.line();
    out.text(binding(tree, target));
    const manual = tree.bindings.at(target).manual;
    out.text(manual ? ".write(" : " = ");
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
        if (next === null) {
            assign(out, tree, target.target, "ts0_items.next().unwrap()");
        } else {
            assign(out, tree, target.target, next);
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

function pattern(out: mut<Writer>, tree: Tree, row: Decompose, form: BindingPattern): void {
    if (form.declare) {
        out.text("let ");
    }
    const structure = form.structure;
    if (structure === null) {
        out.text("[");
    } else {
        out.text(structure);
        out.text(" { ");
    }
    for (let i: uint32 = 0; i < row.named.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        const part = tree.destinations.at(tree.destinations.item(row.named, i));
        if (structure !== null) {
            out.text(part.field);
            out.text(": ");
        }
        if (form.declare && tree.mutable(part.target)) {
            out.text("mut ");
        }
        out.text(binding(tree, part.target));
    }
    out.text(structure === null ? "] = " : ", .. } = ");
    expression(out, tree, row.owner);
}

export function decompose(out: mut<Writer>, tree: Tree, row: Decompose): void {
    const form = row.pattern;
    if (form !== null) {
        return pattern(out, tree, row, form);
    }
    out.text(row.rest === null ? "{ let ts0_source = " : "{ let mut ts0_source = ");
    expression(out, tree, row.owner);
    out.text(";");
    out.depth += 1;
    const rest = row.rest;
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
    out.text("#[allow(unused_assignments)] { ");
    out.text(binding(tree, row.target));
    out.text(" = ");
    expression(out, tree, row.value);
    out.text("; }");
}

export function hold(out: mut<Writer>, tree: Tree, row: Hold): void {
    out.text("let ");
    out.text(binding(tree, row.target));
    out.text(" = ");
    const arm = row.variant;
    if (arm === null) {
        return expression(out, tree, row.value);
    }
    out.text("match &mut ");
    expression(out, tree, row.value);
    out.text(" { ");
    variantPattern(out, arm, true);
    out.text(" => payload, _ => unreachable!() }");
}

function destroy(out: mut<Writer>, tree: Tree, row: Destroy): void {
    // A plain release can specialize to Copy. A scoped binding moves a place
    // and runs any native destructor here, including on a resumed exit.
    out.text(row.native ? "{ let _released = " : endCall(false, row.executor));
    expression(out, tree, row.value);
    if (row.native) {
        out.text("; }");
    } else {
        endTail(out, row.executor);
    }
}

function storage(out: mut<Writer>, tree: Tree, row: Storage): void {
    const name = binding(tree, row.variable.name);
    out.text("let mut space");
    out.text(name);
    out.text(" = tsonic_runtime::Space::<");
    printType(out, tree, row.variable.type);
    out.text(">::new();");
    out.line();
    if (row.input) {
        out.text("space");
        out.text(name);
        out.text(".fill(");
        out.text(name);
        out.text(");");
        out.line();
    }
    out.text("let ");
    out.text(name);
    out.text(" = space");
    out.text(name);
    out.text(".at()");
    guardFields(out, name, tree.bindings.at(row.variable.name).guarded);
}

export function initialize(out: mut<Writer>, tree: Tree, row: Storage | Destroy | Initialize): void {
    if (is<Storage>(row)) {
        storage(out, tree, row);
    } else if (is<Destroy>(row)) {
        destroy(out, tree, row);
    } else if (is<Initialize>(row)) {
        out.text("unsafe { (&raw mut ");
        plain(out, tree, row.place, true);
        out.text(").write(");
        expression(out, tree, row.value);
        out.text(") }");
    }
}

function guardFields(out: mut<Writer>, name: string, count: uint32): void {
    if (count === 0) {
        return;
    }
    out.text(";");
    out.line();
    out.text("let mut fields");
    out.text(name);
    out.text(" = tsonic_runtime::Fields::<");
    out.text(decimal(count));
    out.text(">::new()");
}

export function install(out: mut<Writer>, tree: Tree, row: Installed | FilledObject): void {
    if (is<FilledObject>(row)) {
        out.text("fields");
        out.text(binding(tree, row.owner));
        out.text(".complete()");
        return;
    }
    out.text("unsafe { fields");
    out.text(binding(tree, row.owner));
    out.text(".write(");
    out.text(decimal(row.position));
    out.text(", &raw mut ");
    plain(out, tree, row.place, true);
    out.text(", ");
    expression(out, tree, row.value);
    out.text(") }");
}

export function unreadStore(out: mut<Writer>, tree: Tree, name: Id<Binding>, place: Id<Expression> | null): boolean {
    if (tree.localName(name) === null) {
        return false;
    }
    if (tree.observedName(name) && (place === null || !tree.overwritten(place))) {
        return false;
    }
    out.text("#[allow(unused_assignments)] { ");
    return true;
}

export function store(out: mut<Writer>, tree: Tree, row: Store): void {
    const place = tree.expressions.at(row.place);
    const unused = is<Variable>(place) && unreadStore(out, tree, place.name, row.place);
    const raw = rawPlace(tree, row.place);
    const enclosing = out.access;
    if (raw) {
        out.access = true;
    }
    if (raw) {
        out.text("unsafe { ");
    }
    plain(out, tree, row.place, true);
    out.text(" = ");
    expression(out, tree, row.value);
    if (raw) {
        out.text(" }");
    }
    if (unused) {
        out.text("; }");
    }
    out.access = enclosing;
}

export function grow(out: mut<Writer>, tree: Tree, row: Grow): void {
    const active = row.active;
    if (active !== null) {
        out.text("if ");
        out.text(binding(tree, active.name));
        out.text(" == ");
        out.text(decimal(active.source));
        out.text(" ");
    }
    out.text("{ let (");
    const tag = row.tag;
    if (tag === null) {
        out.text("prefix, suffix");
    } else {
        if (tag.optional) {
            out.text("Some(");
        }
        out.text(tag.path);
        out.text(tag.optional ? "(prefix)), Some(" : "(prefix), ");
        out.text(tag.path);
        out.text(tag.optional ? "(suffix))" : "(suffix)");
    }
    out.text(") = (");
    expression(out, tree, row.target);
    out.text(", ");
    expression(out, tree, row.suffix);
    out.text(tag === null ? "); " : ") else { unreachable!() }; ");
    const items = row.items;
    if (items === null) {
        out.text("tsonic_runtime::words::extend(&*suffix, prefix); ");
    } else if (items.count === 0) {
        out.text("tsonic_runtime::list::spread_list(prefix, 0, core::mem::take(suffix)); ");
    } else {
        for (let i: uint32 = 0; i < items.count; i += 1) {
            out.text("tsonic_runtime::list::add(prefix, ");
            expression(out, tree, tree.expressions.item(items, i));
            out.text("); ");
        }
    }
    out.text("core::mem::swap(prefix, suffix); }");
}

// Only the discriminant is observed. A wildcard leaves the payload in
// place and preserves the checked access of every later projection.
export function evaluate(out: mut<Writer>, tree: Tree, row: Evaluate): void {
    // The impossible successor is checked even when rustc already knows
    // that this particular call returns Infallible (part 2, Divergence).
    if (row.stops) {
        out.text("#[allow(unreachable_code)] { let _ = ");
    }
    expression(out, tree, row.value);
    if (row.stops) {
        out.text("; unreachable!() }");
    }
}

function scrutinee(out: mut<Writer>, tree: Tree, value: Id<Expression>): void {
    const subject = tree.expressions.at(value);
    if (!is<Load>(subject) || !subject.safe) {
        return expression(out, tree, value);
    }
    out.text("*");
    expression(out, tree, subject.pointer);
}

export function testedPattern(out: mut<Writer>, tree: Tree, id: Id<Expression>): boolean {
    const test = tree.expressions.at(id);
    if (is<Matches>(test)) {
        const tags = test.tags;
        if (is<boolean>(tags) || tags.count !== 1 || rawPlace(tree, test.value)) {
            return false;
        }
        out.text("if let ");
        variantPattern(out, tree.tags.at(tree.tags.item(tags, 0)), false);
        out.text(" = ");
        scrutinee(out, tree, test.value);
    } else if (is<Method>(test)) {
        if ((test.name !== "is_none" && test.name !== "is_some") || rawPlace(tree, test.value)) {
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
    out.text("tsonic_runtime::remember(&mut cleanup, ");
    if (!row.hook) {
        out.text(endCall(true, row.executor));
    }
    expression(out, tree, row.value);
    if (!row.hook) {
        endTail(out, row.executor);
    }
    out.text(")");
}
