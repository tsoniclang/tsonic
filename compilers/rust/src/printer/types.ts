import { endCall, endTail, header, queueName, releaseHeader, StepOwner } from "./release/header.js";
import { binding, bindingAttributes, origin, typeSpelling } from "./names.js";
import { concat, decimal } from "../platform/format.js";
import { type Captured, type ClosureCase, type FunctionValue, TaskStart } from "../tree/expression.js";
import type { ArrowForm, Parameter, Type } from "../tree/type.js";
import type { Arrow } from "../tree/item.js";
import { is, type mut, type uint32 } from "@platform/core";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

export function parameter(out: mut<Writer>, tree: Tree, row: Parameter): void {
    const source = tree.localName(row.name);
    if (source !== null && source.input) {
        bindingAttributes(out, tree, row.name);
        origin(out, tree, row.name, true, true);
    }
    if (!tree.bindings.at(row.name).manual && tree.mutable(row.name)) {
        out.text("mut ");
    }
    out.text(binding(tree, row.name));
    out.text(": ");
    printType(out, tree, row.type);
}

function arrayType(out: mut<Writer>, tree: Tree, element: Type, extent: uint32, lifetime: string | null): void {
    if (extent === 0) {
        out.text("tsonic_runtime::Empty<");
        render(out, tree, element, lifetime);
        out.text(">");
        return;
    }
    out.text("[");
    render(out, tree, element, lifetime);
    out.text("; ");
    out.text(decimal(extent));
    out.text("]");
}

export function printType(out: mut<Writer>, tree: Tree, type: Type): void {
    renderType(out, tree, type, type.bound);
}

// The lifetimes that a function with this result declares.
export function lifetimes(result: Type): string {
    return result.separate ? "'a, 'b" : "'a";
}

export function generics(result: Type): string {
    return result.bound ? concat("<", concat(lifetimes(result), ">")) : "";
}

function quantifier(result: Type): string {
    return result.bound ? concat("for", concat(generics(result), " ")) : "";
}

export function renderType(out: mut<Writer>, tree: Tree, type: Type, bound: boolean): void {
    render(out, tree, type, bound ? "'a" : null);
}

function render(out: mut<Writer>, tree: Tree, type: Type, lifetime: string | null): void {
    const inner = type.inner;
    const extent = type.extent;
    if (extent !== null && inner !== null) {
        return arrayType(out, tree, tree.types.at(inner), extent, lifetime);
    }
    if ((type.name === "boxed-object" || type.name === "read-object") && inner !== null) {
        const box = type.name === "boxed-object";
        out.text(box ? "::std::boxed::Box<dyn " : "(dyn ");
        render(out, tree, tree.types.at(inner), null);
        if (type.lifetime) {
            out.text(concat(" + ", lifetime ?? "'_"));
        } else if (!box) {
            out.text(" + 'static");
        }
        out.text(box ? ">" : ")");
        return;
    }
    if (type.name === "once" && inner !== null) {
        out.text("impl FnOnce() -> ");
        render(out, tree, tree.types.at(inner), lifetime);
        out.text(" + Send + 'static");
        return;
    }
    if (type.name === "native-walk" && inner !== null) {
        out.text("tsonic_runtime::sequence::Direct<impl tsonic_runtime::sequence::Walk<Item = ");
        render(out, tree, tree.types.at(inner), lifetime);
        out.text("> + use<>>");
        return;
    }
    if (type.name === "copied-bound" && inner !== null) {
        out.text(concat("&", concat(lifetime ?? "'a", " ")));
        render(out, tree, tree.types.at(inner), lifetime);
        return;
    }
    if (type.name === "slice" && inner !== null) {
        out.text("[");
        render(out, tree, tree.types.at(inner), lifetime);
        out.text("]");
        return;
    }
    if ((type.name === "optional-ref" || type.name === "optional-bound") && inner !== null) {
        const target = tree.types.at(inner).inner;
        out.text(type.name === "optional-ref" ? "Option<&" : "Option<&'a ");
        if (target !== null) {
            render(out, tree, tree.types.at(target), type.name === "optional-bound" ? "'a" : null);
        }
        out.text(">");
        return;
    }
    const name = type.name === "borrowed-local" ? "tsonic_runtime::Borrowed" : type.name;
    if (out.surface && sequenceAlias(out, tree, type)) {
        return;
    }
    const spelling = out.surface ? published(tree, name) : name;
    const tied = type.name === "&'a" || type.name === "&'a mut";
    const reference = tied || type.name === "&" || type.name === "&mut";
    const inside = reference && !type.content ? null : type.separate && lifetime !== null ? "'b" : lifetime;
    if (lifetime !== null && type.address && type.name === "&") {
        out.text(concat("&", lifetime));
    } else if (lifetime !== null && type.address && type.name === "&mut") {
        out.text(concat("&", concat(lifetime, " mut")));
    } else {
        out.text(spelling);
    }
    if (type.lifetime) {
        out.text(concat("<", concat(lifetime ?? "'_", ">")));
    }
    if (inner === null) {
        return;
    }
    if (type.name === "borrowed-local") {
        const local = inside ?? "'_";
        out.text(concat("<", concat(local, ", ")));
    } else if (type.name === "tsonic_runtime::Borrowed") {
        out.text("<'a, ");
    } else {
        out.text(reference ? " " : "<");
    }
    render(out, tree, tree.types.at(inner), inside);
    const second = type.second;
    if (second !== null) {
        out.text(", ");
        render(out, tree, tree.types.at(second), inside);
    }
    if (!reference) {
        out.text(">");
    }
}

function inputs(out: mut<Writer>, tree: Tree, row: Arrow, names: boolean): void {
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (names || i !== 0) {
            out.text(", ");
        }
        if (names) {
            out.text(concat("a", concat(decimal(i), ": ")));
        }
        printType(out, tree, tree.types.at(tree.types.item(row.inputs, i)));
    }
}

function result(out: mut<Writer>, tree: Tree, row: Arrow): void {
    out.text(row.form.plain ? ") -> " : ") -> Result<");
    printType(out, tree, row.result);
    if (!row.form.plain) {
        out.text(", tsonic_runtime::Failure>");
    }
}

function signature(out: mut<Writer>, tree: Tree, row: Arrow): void {
    inputs(out, tree, row, false);
    result(out, tree, row);
}

function invoke(out: mut<Writer>, count: uint32, start: string, bound: boolean): void {
    out.text(start);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (bound || i !== 0) {
            out.text(", ");
        }
        out.text(concat("a", decimal(i)));
    }
    out.text(")");
}

function bindingSignature(out: mut<Writer>, tree: Tree, row: Arrow): void {
    out.text(quantifier(row.result));
    out.text(row.form.consumes ? "FnOnce(E" : "Fn(&E");
    if (row.inputs.count !== 0) {
        out.text(", ");
    }
    signature(out, tree, row);
}

function environmentBound(out: mut<Writer>, form: ArrowForm): void {
    const executor = form.executor;
    if (form.recursive) {
        const queue = queueName(form.group);
        out.text(executor === null ? "E: tsonic_runtime::Step<" : "E: for<'ctx> tsonic_runtime::Step<");
        out.text(queue);
        if (executor !== null) {
            out.text(concat(", &'ctx ", executor));
        }
        out.text(">");
        return;
    }
    out.text("E: tsonic_runtime::TryRelease");
    if (executor !== null) {
        out.text(concat("With<", concat(executor, ">")));
    }
}

function environmentEnd(out: mut<Writer>, form: ArrowForm): void {
    out.text("fn end(self: Box<Self>");
    const executor = form.executor;
    if (form.recursive) {
        out.text(", steps: &mut tsonic_runtime::Steps<");
        out.text(queueName(form.group));
        if (executor !== null) {
            out.text(concat(", &", executor));
        }
        out.text(">");
    } else if (executor !== null) {
        out.text(concat(", ts0_executor: &", executor));
    }
    out.text(") -> Result<(), tsonic_runtime::Failure>");
}

function bindingTrait(out: mut<Writer>, tree: Tree, row: Arrow): void {
    const name = concat("Bound_", row.name);
    typeSpelling(out, name);
    out.text(concat("pub trait ", name));
    const input = row.form.consumes ? "(self: Box<Self>" : "(&self";
    const receiver = concat(generics(row.result), input);
    out.text(concat(" { fn call", receiver));
    inputs(out, tree, row, true);
    result(out, tree, row);
    out.text("; ");
    environmentEnd(out, row.form);
    out.text("; }");
    out.line();
    out.text("impl<");
    environmentBound(out, row.form);
    out.text(", F: ");
    bindingSignature(out, tree, row);
    out.text(concat("> ", name));
    out.text(concat(" for (E, F) { fn call", receiver));
    inputs(out, tree, row, true);
    result(out, tree, row);
    out.text(" { ");
    invoke(out, row.inputs.count, row.form.consumes ? "(self.1)(self.0" : "(self.1)(&self.0", true);
    out.text(" } ");
    environmentEnd(out, row.form);
    if (row.form.recursive) {
        out.text(" { tsonic_runtime::Step::step(self.0, steps) } }");
    } else {
        out.text(
            row.form.executor === null ? " { self.0.try_release() } }" : " { self.0.try_release_with(ts0_executor) } }",
        );
    }
    out.line();
}

export function beginInvocation(out: mut<Writer>, form: ArrowForm | null): void {
    out.text(form !== null && form.pointer ? "function(" : "function.call(");
}

function suppliedCall(out: mut<Writer>, tree: Tree, row: Arrow, reads: boolean): void {
    for (let i: uint32 = 0; i < row.suppliers.count; i += 1) {
        const source = tree.suppliers.at(tree.suppliers.item(row.suppliers, i));
        out.text(concat("if let Self::", source.variant));
        out.text("(function) = self { return ");
        if (!row.form.plain && source.form.plain) {
            out.text("Ok(");
        }
        if (reads && source.form.exclusive) {
            out.text("function.call_ref(");
        } else {
            beginInvocation(out, source.form);
        }
        invoke(out, source.count, "", false);
        if (!row.form.plain && source.form.plain) {
            out.text(")");
        }
        if (row.form.plain && !source.form.plain) {
            out.text('.expect("verified infallible call")');
        }
        out.text("; } ");
    }
}

function caseType(out: mut<Writer>, item: ClosureCase): void {
    out.text(concat(", ", item.name));
    out.text(item.local ? "(" : "(Box<");
    out.text(item.name);
    if (item.borrowed) {
        out.text("<'env>");
    }
    out.text(item.local ? ")" : ">)");
}

function caseCall(out: mut<Writer>, item: ClosureCase): void {
    const entry = item.entry;
    out.text(concat(", Self::", item.name));
    out.text("(environment) => ");
    const producer = is<TaskStart>(entry.effect);
    if (!entry.form.plain || producer) {
        openCall(out, entry.effect);
    }
    out.text(entry.path);
    out.text(entry.form.consumes && !item.local ? "(*environment" : "(environment");
    adapterArguments(out, entry, true);
    if (!entry.form.plain || producer) {
        closeCall(out, entry.effect, lastArgument(entry));
        if (entry.form.plain) {
            out.text('.expect("fresh task cannot fail before admission")');
        }
    }
}

function caseEnd(out: mut<Writer>, item: ClosureCase): void {
    const form = item.entry.form;
    out.text(concat(" if let Self::", item.name));
    out.text(form.recursive ? "(e) = value { return tsonic_runtime::Step::step(" : "(e) = self { return ");
    if (!form.recursive) {
        out.text(endCall(true, form.executor !== null));
    }
    out.text(item.local ? "e" : "*e");
    if (form.recursive) {
        out.text(", steps)");
    } else {
        endTail(out, form.executor !== null);
    }
    out.text(" }");
}

function endArrow(out: mut<Writer>, tree: Tree, row: Arrow): void {
    const executor = row.form.executor;
    const owner = row.form.borrowed ? concat(row.name, "<'_>") : row.name;
    if (row.form.recursive) {
        header(out, new StepOwner(owner, false, false), true, executor, row.form.group);
        out.text("let value = self; ");
        if (executor !== null) {
            out.text("let ts0_executor = steps.executor(); ");
        }
    } else {
        releaseHeader(out, owner, true, executor, false);
    }
    for (let i: uint32 = 0; i < row.suppliers.count; i += 1) {
        const source = tree.suppliers.at(tree.suppliers.item(row.suppliers, i));
        if (source.form.pointer) {
            continue;
        }
        out.text(concat(" if let Self::", source.variant));
        out.text(row.form.recursive ? "(f) = value { " : "(f) = self { ");
        const sourceGroup = source.form.group;
        const group = row.form.group;
        if (group !== null && sourceGroup !== null && sourceGroup === group) {
            out.text("return tsonic_runtime::Step::step(f, steps) }");
            continue;
        }
        out.text("return ");
        out.text(endCall(true, source.form.executor !== null));
        out.text("f");
        endTail(out, source.form.executor !== null);
        out.text(" }");
    }
    if (row.form.mixed) {
        out.text(
            row.form.recursive
                ? " if let Self::Independent(end) = value { return end(false) }"
                : " if let Self::Independent(end) = self { return end(false) }",
        );
    }
    for (let i = row.firstCase; i < row.afterCases; i += 1) {
        caseEnd(out, tree.closures.row(i));
    }
    if (row.form.bound && row.form.recursive) {
        out.text(" if let Self::Bound(f) = value { return f.end(steps) }");
    } else if (row.form.bound) {
        out.text(" if let Self::Bound(f) = self { return f.end(");
        if (executor !== null) {
            out.executor();
        }
        out.text(") }");
    }
    if (row.form.recursive) {
        out.depth -= 1;
    }
    out.text(" Ok(()) } }");
    out.endExecutor();
    releaseHeader(out, owner, false, executor, false);
    if (row.firstCase !== row.afterCases || row.form.bound || row.form.mixed || row.suppliers.count !== 0) {
        out.text(endCall(true, executor !== null));
        out.text("self");
        endTail(out, executor !== null);
        out.text('.expect("infallible environment release")');
    }
    out.text("} }");
    out.endExecutor();
}

function storedArrow(out: mut<Writer>, tree: Tree, row: Arrow): void {
    const path = concat("crate::tsonic_types::", row.name);
    const stored = tree.usage.constructs(path);
    const called = tree.usage.invokes(path);
    // The call is the only use of the bodies that the closures of this type hold, even where nothing alive calls one.
    const callable = called || row.firstCase < row.afterCases;
    if (row.form.bound) {
        bindingTrait(out, tree, row);
    }
    typeSpelling(out, row.name);
    out.text("pub enum ");
    out.text(row.name);
    if (row.form.borrowed) {
        out.text("<'env>");
    }
    out.text(concat(" { #[allow(dead_code)] Plain(", concat(quantifier(row.result), "fn(")));
    signature(out, tree, row);
    out.text(")");
    const bounds = concat(row.form.sent ? " + Send" : "", row.form.sync ? " + Sync" : "");
    const close = concat(bounds, ">)");
    for (let i = row.firstCase; i < row.afterCases; i += 1) {
        caseType(out, tree.closures.row(i));
    }
    for (let i: uint32 = 0; i < row.suppliers.count; i += 1) {
        const source = tree.suppliers.at(tree.suppliers.item(row.suppliers, i));
        out.text(concat(", ", concat(source.variant, "(")));
        out.text(concat(source.name, source.form.borrowed ? "<'env>)" : ")"));
    }
    if (row.form.mixed) {
        out.text(", Independent(Box<dyn FnOnce(bool) -> Result<(), tsonic_runtime::Failure>");
        out.text(close);
    }
    if (callable && row.form.consumes) {
        out.text(", Spent");
    }
    if (stored) {
        out.text(", Stored(Box<dyn ");
        out.text(quantifier(row.result));
        out.text(row.form.consumes ? "FnOnce(" : "Fn(");
        signature(out, tree, row);
        out.text(close);
    }
    if (row.form.bound) {
        out.text(concat(", Bound(Box<dyn Bound_", concat(row.name, close)));
    }
    out.text(" }");
    out.line();
    if (!stored && !callable && !row.form.bound && !row.form.mixed) {
        return endArrow(out, tree, row);
    }
    out.text(row.form.borrowed ? "impl<'env> " : "impl ");
    out.text(row.name);
    out.text(row.form.borrowed ? "<'env> { " : " { ");
    if (stored) {
        out.text("pub fn new(call: impl ");
        out.text(quantifier(row.result));
        out.text(row.form.consumes ? "FnOnce(" : "Fn(");
        signature(out, tree, row);
        out.text(bounds);
        out.text(" + 'static) -> Self { Self::Stored(Box::new(call)) }");
        out.line();
    }
    if (row.form.bound) {
        out.text("pub fn bind<");
        environmentBound(out, row.form);
        out.text(bounds);
        out.text(" + 'static>(owner: E, call: impl ");
        bindingSignature(out, tree, row);
        out.text(bounds);
        out.text(" + 'static) -> Self { Self::Bound(Box::new((owner, call))) }");
        out.line();
    }
    if (row.form.mixed) {
        out.text("pub fn into_independent(self) -> Box<dyn FnOnce(bool) -> Result<(), tsonic_runtime::Failure>");
        out.text(bounds);
        out.text("> { let Self::Independent(job) = self else { unreachable!() }; job }");
        out.line();
    }
    if (callable) {
        if (row.firstCase < row.afterCases) {
            out.text("#[allow(dead_code)] ");
        }
        storedCall(out, tree, row, stored);
        if (row.form.exclusive && !row.form.consumes) {
            out.line();
            out.text("#[allow(dead_code)] ");
            readCall(out, tree, row, stored);
        }
    }
    out.text(" }");
    out.line();
    endArrow(out, tree, row);
}

function storedCall(out: mut<Writer>, tree: Tree, row: Arrow, stored: boolean): void {
    out.text(concat("pub fn call", generics(row.result)));
    out.text(row.form.consumes || row.form.exclusive ? "(&mut self" : "(&self");
    inputs(out, tree, row, true);
    result(out, tree, row);
    out.text(" { ");
    suppliedCall(out, tree, row, false);
    out.text(
        row.form.consumes
            ? "match std::mem::replace(self, Self::Spent) { Self::Spent => unreachable!(), Self::Plain(f) => "
            : "match self { Self::Plain(f) => ",
    );
    invoke(out, row.inputs.count, "f(", false);
    for (let i = row.firstCase; i < row.afterCases; i += 1) {
        caseCall(out, tree.closures.row(i));
    }
    if (stored) {
        invoke(out, row.inputs.count, ", Self::Stored(f) => f(", false);
    }
    if (row.form.bound) {
        invoke(out, row.inputs.count, ", Self::Bound(f) => f.call(", false);
    }
    if (row.form.mixed) {
        out.text(", Self::Independent(job) => job(true)");
        if (row.form.plain) {
            out.text('.expect("infallible independent invocation")');
        }
    }
    if (row.suppliers.count !== 0) {
        out.text(", _ => unreachable!()");
    }
    out.text(" } }");
}

// A shared loan reaches only functions that change nothing. The checker lends a changing one exclusively.
function readCall(out: mut<Writer>, tree: Tree, row: Arrow, stored: boolean): void {
    out.text(concat("pub fn call_ref", concat(generics(row.result), "(&self")));
    inputs(out, tree, row, true);
    result(out, tree, row);
    out.text(" { ");
    suppliedCall(out, tree, row, true);
    out.text("match self { Self::Plain(f) => ");
    invoke(out, row.inputs.count, "f(", false);
    let excluded = row.suppliers.count !== 0;
    for (let i = row.firstCase; i < row.afterCases; i += 1) {
        const item = tree.closures.row(i);
        if (item.mutates) {
            excluded = true;
        } else {
            caseCall(out, item);
        }
    }
    if (stored) {
        invoke(out, row.inputs.count, ", Self::Stored(f) => f(", false);
    }
    if (row.form.bound) {
        invoke(out, row.inputs.count, ", Self::Bound(f) => f.call(", false);
    }
    if (excluded) {
        out.text(", _ => unreachable!()");
    }
    out.text(" } }");
}

export function arrowType(out: mut<Writer>, tree: Tree, row: Arrow): void {
    const path = concat("crate::tsonic_types::", row.name);
    if (!tree.usage.names(path) && !tree.usage.constructs(path) && !tree.usage.invokes(path)) {
        return;
    }
    if (!row.form.pointer) {
        return storedArrow(out, tree, row);
    }
    typeSpelling(out, row.name);
    out.text("pub type ");
    out.text(row.name);
    out.text(concat(" = ", concat(quantifier(row.result), "fn(")));
    signature(out, tree, row);
    out.text(";");
}

export function functionItem(out: mut<Writer>, row: FunctionValue): void {
    const effect = row.effect;
    const direct = is<boolean>(effect) && (row.form.plain || effect);
    if (direct && row.arity.accepted === row.arity.forwarded) {
        return out.text(row.path);
    }
    adapterInputs(out, row);
    if (!direct) {
        openCall(out, effect);
    }
    out.text(row.path);
    out.text("(");
    adapterArguments(out, row, false);
    if (!direct) {
        closeCall(out, effect, lastArgument(row));
        if (row.form.plain) {
            out.text('.expect("fresh task cannot fail before admission")');
        }
    }
}

export function jobEnd(out: mut<Writer>, row: FunctionValue, capture: Captured | null): void {
    out.text(capture === null ? ", |_| " : ", |environment| ");
    openCall(out, row.effect);
    out.text(row.path);
    out.text(capture === null ? "()" : "(environment)");
    closeCall(out, row.effect, null);
    out.text(capture === null ? ", |()| Ok(()))" : ", tsonic_runtime::TryRelease::try_release)");
}

function adapterInputs(out: mut<Writer>, row: FunctionValue): void {
    out.text("|");
    for (let i: uint32 = 0; i < row.arity.accepted; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        out.text(i < row.arity.forwarded ? concat("a", decimal(i)) : "_");
    }
    out.text("| ");
}

// The executor is the last argument of an adapter.
function lastArgument(row: FunctionValue): string | null {
    return row.arity.forwarded === 0 ? null : concat("a", decimal(row.arity.forwarded - 1));
}

function adapterArguments(out: mut<Writer>, row: FunctionValue, capture: boolean): void {
    for (let i: uint32 = 0; i < row.arity.forwarded; i += 1) {
        if (i !== 0 || capture) {
            out.text(", ");
        }
        out.text("a");
        out.text(decimal(i));
        const effect = row.effect;
        if (is<TaskStart>(effect) && effect.caller && i + 1 === row.arity.forwarded) {
            out.text(".clone()");
        }
    }
    out.text(")");
}

// The API describes a type by its public alias, even when the internal
// routine is re-exported directly. Match the whole type atom, never a prefix.
export function published(tree: Tree, name: string): string {
    for (let i: uint32 = 0; i < tree.publicNames.count(); i += 1) {
        const row = tree.publicNames.row(i);
        const path = concat("crate::tsonic_types::", row.target);
        if (name === path) {
            return concat("crate::types::", row.name);
        }
    }
    return name;
}

function sequenceAlias(out: mut<Writer>, tree: Tree, type: Type): boolean {
    const inner = type.inner;
    if (inner === null) {
        return false;
    }
    for (let i: uint32 = 0; i < tree.publicNames.count(); i += 1) {
        const row = tree.publicNames.row(i);
        const value = row.representation;
        if (value === null || value.name !== type.name) {
            continue;
        }
        const element = value.inner;
        if (element !== null && element.same(inner)) {
            out.text(concat("crate::types::", row.name));
            return true;
        }
    }
    return false;
}

export function beginTask(out: mut<Writer>, completion: boolean): void {
    out.text("tsonic_runtime::task::");
    out.text(completion ? "started_with(tsonic_runtime::native_future(" : "started(");
}

// A fallible table can contain a plain implementation.
export function openCall(out: mut<Writer>, effect: boolean | TaskStart): void {
    if (is<TaskStart>(effect)) {
        beginTask(out, false);
    } else if (!effect) {
        out.text("Ok(");
    }
}

export function closeCall(out: mut<Writer>, effect: boolean | TaskStart, executor: string | null): void {
    if (is<TaskStart>(effect)) {
        releaseArgument(out, effect.release, executor);
        out.text(")");
    } else if (!effect) {
        out.text(")");
    }
}

// The task keeps this function until its result is claimed or ended. A result that needs an executor takes a clone along.
function releaseArgument(out: mut<Writer>, release: uint32, executor: string | null): void {
    if (release === 3) {
        out.text(", { let ts0_executor = ");
        if (executor === null) {
            out.executorName();
        } else {
            out.text(executor);
        }
        out.text(".clone(); move |value| tsonic_runtime::TryReleaseWith::try_release_with(value, &ts0_executor) }");
    } else if (release === 2) {
        out.text(", tsonic_runtime::TryRelease::try_release");
    } else {
        out.text(release === 1 ? ", |value| { tsonic_runtime::Release::release(value); Ok(()) }" : ", |_| Ok(())");
    }
}

export function taskResult(out: mut<Writer>, release: uint32, executor: string | null): void {
    releaseArgument(out, release, executor);
    out.text(")");
}

// The waiting frame owns its executor for longer than this result, so the function borrows it.
export function heldResult(out: mut<Writer>, release: uint32): void {
    if (release === 3) {
        out.text(", |value| tsonic_runtime::TryReleaseWith::try_release_with(value, ");
        out.executor();
        out.text("))");
    } else {
        taskResult(out, release, null);
    }
    out.text(".await");
}
