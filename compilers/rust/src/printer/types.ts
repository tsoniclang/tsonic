import { endCall, endTail, releaseHeader, header } from "./step.js";
import { binding, bindingAttributes, typeSpelling } from "./names.js";
import { concat, decimal } from "../platform/format.js";
import { type Captured, type FunctionValue, TaskStart } from "../tree/expression.js";
import type { ArrowForm, Parameter, Type } from "../tree/type.js";
import type { Arrow } from "../tree/item.js";
import { quote } from "./words.js";

import { is, type mut, type uint32 } from "@platform/core";
import type { Tree } from "../tree/tree.js";

import type { Writer } from "./writer.js";

export function parameter(out: mut<Writer>, tree: Tree, row: Parameter): void {
    const source = tree.localName(row.name);
    if (source !== null && source.input) {
        bindingAttributes(out, tree, row.name);
    }
    if (tree.mutable(row.name)) {
        out.text("mut ");
    }
    out.text(binding(tree, row.name));
    out.text(": ");
    printType(out, tree, row.type);
}

function arrayType(out: mut<Writer>, tree: Tree, element: Type, extent: uint32): void {
    if (extent === 0) {
        out.text("tsonic_runtime::Empty<");
        printType(out, tree, element);
        out.text(">");
        return;
    }
    out.text("[");
    printType(out, tree, element);
    out.text("; ");
    out.text(decimal(extent));
    out.text("]");
}

export function printType(out: mut<Writer>, tree: Tree, type: Type): void {
    const inner = type.inner;
    const extent = type.extent;
    if (extent !== null && inner !== null) {
        return arrayType(out, tree, tree.types.at(inner), extent);
    }
    if (type.name === "once" && inner !== null) {
        out.text("impl FnOnce() -> ");
        printType(out, tree, tree.types.at(inner));
        out.text(" + Send + 'static");
        return;
    }
    if (type.name === "native-walk" && inner !== null) {
        out.text("tsonic_runtime::sequence::Direct<impl tsonic_runtime::sequence::Walk<Item = ");
        printType(out, tree, tree.types.at(inner));
        out.text("> + use<>>");
        return;
    }
    if (type.name === "copied-bound" && inner !== null) {
        out.text("&'a ");
        printType(out, tree, tree.types.at(inner));
        return;
    }
    if (type.name === "slice" && inner !== null) {
        out.text("[");
        printType(out, tree, tree.types.at(inner));
        out.text("]");
        return;
    }
    if ((type.name === "optional-ref" || type.name === "optional-bound") && inner !== null) {
        const target = tree.types.at(inner).inner;
        out.text(type.name === "optional-ref" ? "Option<&" : "Option<&'a ");
        if (target !== null) {
            printType(out, tree, tree.types.at(target));
        }
        out.text(">");
        return;
    }
    const name = type.name === "borrowed-local" ? "tsonic_runtime::Borrowed" : type.name;
    if (out.surface && sequenceAlias(out, tree, type)) {
        return;
    }
    const spelling = out.surface ? published(tree, name) : name;
    out.text(spelling);
    if (inner === null) {
        return;
    }
    const generic =
        type.name !== "&'a" &&
        type.name !== "&'a mut" &&
        type.name !== "&" &&
        type.name !== "&mut" &&
        type.name !== "*const" &&
        type.name !== "*mut";
    if (type.name === "tsonic_runtime::mutex::Guard" || type.name === "borrowed-local") {
        out.text("<'_, ");
    } else if (type.name === "tsonic_runtime::Borrowed") {
        out.text("<'a, ");
    } else {
        out.text(generic ? "<" : " ");
    }
    printType(out, tree, tree.types.at(inner));
    const second = type.second;
    if (second !== null) {
        out.text(", ");
        printType(out, tree, tree.types.at(second));
    }
    if (generic) {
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
    out.text(row.form.consumes ? "FnOnce(E" : "Fn(&E");
    if (row.inputs.count !== 0) {
        out.text(", ");
    }
    signature(out, tree, row);
}

function environmentBound(out: mut<Writer>, form: ArrowForm): void {
    const executor = form.executor;
    if (form.recursive) {
        out.text("E: 'static + ");
        out.text(
            executor === null
                ? "tsonic_runtime::Step"
                : concat("for<'a> tsonic_runtime::Step<&'a ", concat(executor, ">")),
        );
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
        out.text(", steps: &mut tsonic_runtime::Steps");
        if (executor !== null) {
            out.text(concat("<&", concat(executor, ">")));
        }
    } else if (executor !== null) {
        out.text(concat(", ts0_executor: &", executor));
    }
    out.text(") -> Result<(), tsonic_runtime::Failure>");
}

function bindingTrait(out: mut<Writer>, tree: Tree, row: Arrow): void {
    const name = concat("Bound_", row.name);
    typeSpelling(out, name);
    out.text(concat("pub trait ", name));
    const receiver = row.form.consumes ? "(self: Box<Self>" : "(&self";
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
        out.text(" { steps.boxed(Box::new(self.0)); Ok(()) } }");
    } else {
        out.text(
            row.form.executor === null ? " { self.0.try_release() } }" : " { self.0.try_release_with(ts0_executor) } }",
        );
    }
    out.line();
}

export function beginInvocation(out: mut<Writer>, form: ArrowForm | null): void {
    if (form === null || !form.typed) {
        out.text("unsafe { (function.call())(function.environment()");
    } else {
        out.text(form.pointer ? "function(" : "function.call(");
    }
}

function suppliedCall(out: mut<Writer>, tree: Tree, row: Arrow): void {
    for (let i: uint32 = 0; i < row.suppliers.count; i += 1) {
        const source = tree.suppliers.at(tree.suppliers.item(row.suppliers, i));
        out.text(concat("if let Self::", source.tag));
        out.text("(function) = self { return ");
        if (!row.form.plain && source.form.plain) {
            out.text("Ok(");
        }
        beginInvocation(out, source.form);
        invoke(out, source.count, "", !source.form.typed);
        if (!source.form.typed) {
            out.text(" }");
        }
        if (!row.form.plain && source.form.plain) {
            out.text(")");
        }
        if (row.form.plain && !source.form.plain) {
            out.text('.expect("verified infallible call")');
        }
        out.text("; } ");
    }
}

function endArrow(out: mut<Writer>, tree: Tree, row: Arrow): void {
    const executor = row.form.executor;
    if (row.form.recursive) {
        header(out, row.name, true, executor);
        // Step owns the initialized enum. Read it once, moving any
        // environment into the walk before retiring the enum storage.
        out.text("let value = unsafe { at.read() }; ");
        if (executor !== null) {
            out.text("let ts0_executor = steps.executor(); ");
        }
    } else {
        releaseHeader(out, row.name, true, executor, false);
    }
    for (let i: uint32 = 0; i < row.suppliers.count; i += 1) {
        const source = tree.suppliers.at(tree.suppliers.item(row.suppliers, i));
        if (source.form.pointer) {
            continue;
        }
        out.text(concat(" if let Self::", source.tag));
        out.text(row.form.recursive ? "(f) = value { " : "(f) = self { ");
        if (row.form.recursive && source.form.recursive && (source.form.executor !== null) === (executor !== null)) {
            out.text("steps.boxed(Box::new(f)); return Ok(()) }");
            continue;
        }
        out.text("return ");
        out.text(endCall(true, source.form.executor !== null));
        out.text("f");
        out.text(endTail(source.form.executor !== null));
        out.text(" }");
    }
    if (row.form.mixed) {
        out.text(
            row.form.recursive
                ? " if let Self::Independent(end) = value { return end(false) }"
                : " if let Self::Independent(end) = self { return end(false) }",
        );
    }
    if (row.form.bound && row.form.recursive) {
        out.text(" if let Self::Bound(f) = value { return f.end(steps) }");
    } else if (row.form.bound) {
        out.text(" if let Self::Bound(f) = self { return f.end(");
        if (executor !== null) {
            out.text("ts0_executor");
        }
        out.text(") }");
    }
    if (row.form.recursive) {
        out.depth -= 1;
    }
    out.text(" Ok(()) } }");
    releaseHeader(out, row.name, false, executor, false);
    if (row.form.bound || row.form.mixed || row.suppliers.count !== 0) {
        out.text(endCall(true, executor !== null));
        out.text("self");
        out.text(endTail(executor !== null));
        out.text('.expect("infallible environment release")');
    }
    out.text("} }");
}

function storedArrow(out: mut<Writer>, tree: Tree, row: Arrow): void {
    const path = concat("crate::tsonic_types::", row.name);
    const stored = tree.usage.constructs(path);
    const called = tree.usage.invokes(path);
    if (row.form.bound) {
        bindingTrait(out, tree, row);
    }
    typeSpelling(out, row.name);
    out.text("pub enum ");
    out.text(row.name);
    out.text(" { #[allow(dead_code)] Plain(fn(");
    signature(out, tree, row);
    out.text(")");
    const bounds = concat(row.form.sent ? " + Send" : "", row.form.sync ? " + Sync" : "");
    const close = concat(bounds, ">)");
    for (let i: uint32 = 0; i < row.suppliers.count; i += 1) {
        const source = tree.suppliers.at(tree.suppliers.item(row.suppliers, i));
        out.text(concat(", ", concat(source.tag, "(")));
        out.text(concat(source.name, ")"));
    }
    if (row.form.mixed) {
        out.text(", Independent(Box<dyn FnOnce(bool) -> Result<(), tsonic_runtime::Failure>");
        out.text(close);
    }
    if (called && row.form.consumes) {
        out.text(", Spent");
    }
    if (stored) {
        out.text(row.form.consumes ? ", Stored(Box<dyn FnOnce(" : ", Stored(Box<dyn Fn(");
        signature(out, tree, row);
        out.text(close);
    }
    if (row.form.bound) {
        out.text(concat(", Bound(Box<dyn Bound_", concat(row.name, close)));
    }
    out.text(" }");
    out.line();
    if (!stored && !called && !row.form.bound) {
        return endArrow(out, tree, row);
    }
    out.text("impl ");
    out.text(row.name);
    out.text(" { ");
    if (stored) {
        out.text(row.form.consumes ? "pub fn new(call: impl FnOnce(" : "pub fn new(call: impl Fn(");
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
        out.text("pub fn into_retirement(self) -> Box<dyn FnOnce(bool) -> Result<(), tsonic_runtime::Failure>");
        out.text(bounds);
        out.text("> { let Self::Independent(job) = self else { unreachable!() }; job }");
        out.line();
    }
    if (called) {
        storedCall(out, tree, row, stored);
    }
    out.text(" }");
    out.line();
    endArrow(out, tree, row);
}

function storedCall(out: mut<Writer>, tree: Tree, row: Arrow, stored: boolean): void {
    out.text(row.form.consumes ? "pub fn call(&mut self" : "pub fn call(&self");
    inputs(out, tree, row, true);
    result(out, tree, row);
    out.text(" { ");
    suppliedCall(out, tree, row);
    out.text(
        row.form.consumes
            ? "match std::mem::replace(self, Self::Spent) { Self::Spent => unreachable!(), Self::Plain(f) => "
            : "match self { Self::Plain(f) => ",
    );
    invoke(out, row.inputs.count, "f(", false);
    if (stored) {
        invoke(out, row.inputs.count, ", Self::Stored(f) => f(", false);
    }
    if (row.form.bound) {
        invoke(out, row.inputs.count, ", Self::Bound(f) => f.call(", false);
    }
    if (row.form.mixed) {
        out.text(", Self::Independent(job) => job(true)");
        if (row.form.plain) {
            out.text('.expect("infallible retirement")');
        }
    }
    if (row.suppliers.count !== 0) {
        out.text(", _ => unreachable!()");
    }
    out.text(" } }");
}

export function arrowType(out: mut<Writer>, tree: Tree, row: Arrow): void {
    if (row.form.typed && !row.form.pointer) {
        return storedArrow(out, tree, row);
    }
    if (tree.usage.privateTypes && !tree.usage.names(concat("crate::tsonic_types::", row.name))) {
        return;
    }
    typeSpelling(out, row.name);
    out.text("pub type ");
    out.text(row.name);
    if (row.form.pointer) {
        out.text(" = fn(");
        signature(out, tree, row);
        return out.text(";");
    }
    out.text(" = tsonic_runtime::function::Function<unsafe fn(*mut ()");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        out.text(", ");
        printType(out, tree, tree.types.at(tree.types.item(row.inputs, i)));
    }
    result(out, tree, row);
    const executor = row.form.executor;
    if (executor !== null) {
        out.text(concat(", tsonic_runtime::function::EndWith<", concat(executor, ">")));
    }
    out.text(">;");
}

export function functionItem(out: mut<Writer>, row: FunctionValue): void {
    const effect = row.effect;
    const direct = row.form.plain || (is<boolean>(effect) && effect);
    if (direct && row.arity.accepted === row.arity.forwarded) {
        return out.text(row.path);
    }
    adapterInputs(out, row, false);
    if (!direct) {
        out.text("Ok(");
    }
    out.text(row.path);
    out.text("(");
    adapterArguments(out, row, false);
    if (!direct) {
        out.text(")");
    }
}

export function adapterStart(out: mut<Writer>, tree: Tree, row: FunctionValue, capture: Captured | null): void {
    const typed = row.form.typed;
    if (!typed && !out.access) {
        out.text("unsafe { ");
    }
    out.text(row.alias);
    if (capture === null) {
        out.text(typed ? "::Plain(" : "::plain(");
    } else {
        const local = capture.local;
        if (typed) {
            out.text(row.form.bound ? "::bind(" : "::new({ let environment = ");
        } else if (local === null) {
            out.text("::owned(");
        } else {
            out.text("::local(");
            out.text(binding(tree, local));
            out.text(", ");
        }
    }
}

// Raw fields belong only to the invocation on the receiving thread. Transfer
// the original references and owners in a tuple with their real lifetimes.
export function jobEnd(out: mut<Writer>, row: FunctionValue, capture: Captured | null): void {
    out.text(capture === null ? ", |_| " : ", |environment| ");
    openCall(out, row.effect);
    out.text(row.path);
    out.text(capture === null ? "()" : "(environment)");
    closeCall(out, row.effect);
    out.text(capture === null ? ", |()| Ok(()))" : ", tsonic_runtime::TryRelease::try_release)");
}

export function adapterInputs(out: mut<Writer>, row: FunctionValue, environment: boolean): void {
    const typed = row.form.typed;
    if (typed) {
        out.text(!environment ? "|" : row.form.bound ? ", |environment" : "; move |");
    } else {
        out.text("&tsonic_runtime::function::Code { call: |_env");
    }
    for (let i: uint32 = 0; i < row.arity.accepted; i += 1) {
        if (i !== 0 || !typed || (environment && row.form.bound)) {
            out.text(", ");
        }
        out.text(i < row.arity.forwarded ? concat("a", decimal(i)) : "_");
    }
    out.text("| ");
}

export function adapterArguments(out: mut<Writer>, row: FunctionValue, capture: boolean): void {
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

export function adapterEnd(out: mut<Writer>, row: FunctionValue, capture: Captured | null): void {
    if (row.form.typed) {
        return out.text(capture === null || row.form.bound ? ")" : " })");
    }
    out.text(", release: tsonic_runtime::function::");
    const executor = row.form.executor;
    if (capture === null) {
        out.text(executor === null ? "nothing" : "nothing_with");
    } else {
        out.text(capture.local === null ? "free" : "end");
        if (capture.recursive) {
            out.text("_steps");
        }
        out.text(executor === null ? "::<" : "_with::<");
        out.text(capture.name);
        if (executor !== null) {
            out.text(concat(", ", executor));
        }
        out.text(">");
    }
    const enclosing = out.access;
    out.text(enclosing ? " })" : " }) }");
}

// The API describes a type by its public alias, even when the internal
// routine is re-exported directly. Match the whole type atom, never a prefix.
export function published(tree: Tree, name: string): string {
    for (let i: uint32 = 0; i < tree.publicNames.count(); i += 1) {
        const row = tree.publicNames.row(i);
        const path = concat("crate::tsonic_types::", row.target);
        if (name === concat("::std::boxed::Box<dyn ", concat(path, ">"))) {
            return concat("::std::boxed::Box<dyn crate::types::", concat(row.name, ">"));
        }
        if (name === path) {
            return concat("crate::types::", row.name);
        }
        if (name === concat("dyn ", path)) {
            return concat("dyn crate::types::", row.name);
        }
        if (name === concat("(dyn ", concat(path, " + 'static)"))) {
            return concat("(dyn crate::types::", concat(row.name, " + 'static)"));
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

export function beginTask(out: mut<Writer>, completion: boolean, installed: boolean): void {
    if (installed) {
        out.text("tsonic_runtime::task::");
        return out.text(completion ? "started_with(tsonic_runtime::native_future(" : "started(");
    }
    out.text("tsonic_runtime::task::");
    out.text(completion ? "begin_with(tsonic_runtime::native_future(" : "begin(");
}

// A fallible table can contain a plain implementation.
export function openCall(out: mut<Writer>, effect: boolean | TaskStart): void {
    if (is<TaskStart>(effect)) {
        beginTask(out, false, effect.installed);
    } else if (!effect) {
        out.text("Ok(");
    }
}

export function closeCall(out: mut<Writer>, effect: boolean | TaskStart): void {
    if (is<TaskStart>(effect)) {
        taskResult(out, effect.release, effect.place, effect.installed);
    } else if (!effect) {
        out.text(")");
    }
}

export function releaseArgument(out: mut<Writer>, release: uint32): void {
    if (release === 2) {
        out.text(", tsonic_runtime::TryRelease::try_release");
    } else {
        out.text(release === 1 ? ", |value| { tsonic_runtime::Release::release(value); Ok(()) }" : ", |_| Ok(())");
    }
}

export function taskResult(out: mut<Writer>, release: uint32, place: string | null, installed: boolean): void {
    releaseArgument(out, release);
    if (installed) {
        return out.text(")");
    }
    if (place === null) {
        return out.text(").await");
    }
    out.text(", ");
    quote(out, place);
    out.text(")");
}
