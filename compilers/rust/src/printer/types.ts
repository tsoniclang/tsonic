import { Literal } from "../tree/literal.js";
import { numberText } from "./numbers.js";
import { appendRow } from "@platform/list";
import type { Run } from "../tree/run.js";
import {
    endCall,
    endStep,
    endTail,
    stepTrait,
    stepSignature,
    type StepOwner,
    queueName,
    ReleaseForm,
    releaseHeader,
    releaseTrait,
    releaseSignature,
    smallRelease,
    stepOwner,
} from "./release/header.js";
import {
    typeParameters,
    Names,
    namedArguments,
    binding,
    bindingAttributes,
    declaredLifetimes,
    lifetimePrefix,
    lifetimeArguments,
    lifetimeName,
    origin,
    routinePath,
} from "./names.js";
import { concat, decimal } from "../platform/format.js";
import { type Captured, type ClosureCase, type FunctionValue, type JobValue, TaskStart } from "../tree/expression.js";
import type { ArrowForm, Parameter, Type } from "../tree/type.js";
import { type Arrow, type Enumeration, TypeEnd } from "../tree/item.js";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

export function whereBounds(out: mut<Writer>, tree: Tree, predicates: Run<Type> | null, declared: uint32): void {
    if (predicates === null) {
        return;
    }
    out.line();
    out.text("where");
    out.depth += 1;
    for (let i: uint32 = 0; i < predicates.count; i += 1) {
        out.line();
        const subject = tree.types.at(tree.types.item(predicates, i));
        const bounds = subject.bounds;
        if (bounds === null) {
            throw new Error("Missing Rust predicate trait");
        }
        if (subject.declared !== 0) {
            out.text("for<");
            for (let j: uint32 = 0; j < subject.declared; j += 1) {
                if (j !== 0) {
                    out.text(", ");
                }
                out.text(lifetimeName(declared + j + 1));
            }
            out.text("> ");
        }
        printType(out, tree, subject);
        for (let j: uint32 = 0; j < bounds.count; j += 1) {
            out.text(j === 0 ? ": " : " + ");
            printType(out, tree, tree.types.at(tree.types.item(bounds, j)));
        }
        out.text(",");
    }
    out.depth -= 1;
    out.line();
}

function projectCarrier(out: mut<Writer>, route: string, carrier: string, array: boolean): void {
    out.line();
    out.text("impl<T: ");
    out.text(route);
    out.text(array ? ", const N: usize> " : "> ");
    out.text(route);
    out.text(" for ");
    out.text(carrier);
    out.text(" { type Via = T::Via; }");
}

function projectLeaf(out: mut<Writer>, tree: Tree, route: string, leaf: Type, marker: string): void {
    out.line();
    out.text("impl ");
    out.text(route);
    out.text(" for ");
    printType(out, tree, leaf);
    out.text(" { type Via = ");
    out.text(marker);
    out.text("; }");
}

// The runtime implements the entire walk. The local trait only selects
// the same marker through each of its transparent carriers.
function projectRelease(out: mut<Writer>, tree: Tree, row: TypeEnd, fails: boolean): void {
    const leaf = row.foreign;
    if (leaf === null) {
        return;
    }
    const route = row.route;
    if (row.introduceRoute) {
        out.line();
        out.bind(route);
        out.text("pub trait ");
        out.text(route);
        out.text(": ");
        out.path(fails ? "tsonic_runtime::TryRelease" : "tsonic_runtime::Release");
        out.text("<Self::Via> { type Via; }");
        projectCarrier(out, route, "Option<T>", false);
        projectCarrier(out, route, "Vec<T>", false);
        projectCarrier(out, route, "[T; N]", true);
        projectCarrier(out, route, "core::cell::UnsafeCell<T>", false);
        const leaves = row.nativeRoutes;
        if (leaves !== null) {
            for (let i: uint32 = 0; i < leaves.count; i += 1) {
                projectLeaf(out, tree, route, tree.types.at(tree.types.item(leaves, i)), "()");
            }
        }
    }
    projectLeaf(out, tree, route, leaf, row.witness);
}

export function releaseApplication(out: mut<Writer>, tree: Tree, row: TypeEnd | Enumeration, form: ReleaseForm): void {
    if (is<TypeEnd>(row) && row.introduce) {
        out.line();
        out.bind(row.name);
        out.text("pub struct ");
        out.text(row.name);
        out.text(";");
    }
    let selected = form;
    if (is<TypeEnd>(row)) {
        projectRelease(out, tree, row, form.fails);
        selected.witness = row.witness;
    }
    releaseTrait(out, selected);
    const foreign = is<TypeEnd>(row) ? row.foreign : null;
    if (foreign === null) {
        appliedOwner(out, tree, row, "'_");
    } else {
        printType(out, tree, foreign);
    }
    if (is<TypeEnd>(row)) {
        whereBounds(out, tree, row.predicates, 0);
    }
    releaseSignature(out, form);
}

function appliedOwner(out: mut<Writer>, tree: Tree, row: TypeEnd | Enumeration, lifetime: string): void {
    out.text(is<TypeEnd>(row) ? row.name : row.name);
    const prefix = lifetimePrefix(is<TypeEnd>(row) ? row.lifetimes : row.lifetime ? 1 : 0, lifetime);
    const actuals = is<TypeEnd>(row) ? row.releaseArguments : row.releaseArguments;
    if (actuals === null) {
        const parameters = is<TypeEnd>(row) ? row.parameters : row.parameters;
        out.text(typeParameters(tree, parameters, prefix, false));
    } else {
        argumentsOf(out, tree, actuals, prefix);
    }
}

export function stepHeader(
    out: mut<Writer>,
    tree: Tree,
    owner: StepOwner,
    form: ReleaseForm,
    group: uint32 | null,
): void {
    const row = owner.declaration;
    const queue = owner.tied ? concat(queueName(group), "<'a>") : queueName(group);
    const parameters = row === null ? null : is<TypeEnd>(row) ? row.releaseParameters : row.releaseParameters;
    const stepOnly = is<TypeEnd>(row) && row.stepOnly;
    if (row === null) {
        releaseHeader(out, concat(owner.name, lifetimeArguments(owner.lifetimes, "'_")), form);
    } else if (!stepOnly) {
        let declared = new ReleaseForm(form.fails, form.executor, false, false);
        declared.binders = typeParameters(tree, parameters, "", true);
        releaseApplication(out, tree, row, declared);
    }
    const binders = typeParameters(tree, parameters, owner.tied ? "<'a" : "", true);
    stepTrait(out, queue, form, binders, stepOnly);
    const lifetime = owner.tied ? "'a" : "'_";
    if (row === null) {
        out.text(concat(owner.name, lifetimeArguments(owner.lifetimes, lifetime)));
    } else {
        appliedOwner(out, tree, row, lifetime);
        if (is<TypeEnd>(row)) {
            whereBounds(out, tree, row.predicates, 0);
        }
    }
    stepSignature(out, queue, form.executor, owner.changes);
}

export function parameter(out: mut<Writer>, tree: Tree, row: Parameter): void {
    const source = tree.localName(row.name);
    if (source !== null && source.input) {
        bindingAttributes(out, tree, row.name);
        origin(out, tree, row.name, true, true);
    }
    const bindingRow = tree.bindings.at(row.name);
    if (!bindingRow.manual && !bindingRow.rebound && tree.mutable(row.name)) {
        out.text("mut ");
    }
    out.text(binding(tree, row.name));
    out.text(": ");
    inputType(out, tree, row.type);
}

function arrayType(out: mut<Writer>, tree: Tree, element: Type, extent: uint32 | string, names: Names): void {
    if (!is<string>(extent) && extent === 0) {
        out.path("tsonic_runtime::Empty");
        out.text("<");
        render(out, tree, element, names);
        out.text(">");
        return;
    }
    out.text("[");
    render(out, tree, element, names);
    out.text("; ");
    out.text(is<string>(extent) ? extent : decimal(extent));
    out.text("]");
}

export function inputType(out: mut<Writer>, tree: Tree, type: Type): void {
    spellType(out, tree, type, type.bound, true);
}

export function printType(out: mut<Writer>, tree: Tree, type: Type): void {
    renderType(out, tree, type, type.bound);
}

export function pathArguments(out: mut<Writer>, tree: Tree, args: Run<Type> | null): void {
    if (args !== null) {
        out.text("::");
        argumentsOf(out, tree, args, "");
    }
}

export function argumentsOf(out: mut<Writer>, tree: Tree, args: Run<Type>, initial: string): void {
    typeArguments(out, tree, args, false, initial);
}

function typeArguments(out: mut<Writer>, tree: Tree, args: Run<Type>, inferred: boolean, initial: string): void {
    out.text(initial === "" ? "<" : initial);
    for (let i: uint32 = 0; i < args.count; i += 1) {
        if (i !== 0 || initial !== "") {
            out.text(", ");
        }
        const argument = tree.types.at(tree.types.item(args, i));
        spellType(out, tree, argument, argument.bound, inferred);
    }
    out.text(">");
}

export function generics(result: Type): string {
    return result.bound ? declaredLifetimes(result.declared) : "";
}

function quantifier(result: Type): string {
    return result.bound ? concat("for", concat(generics(result), " ")) : "";
}

export function renderType(out: mut<Writer>, tree: Tree, type: Type, bound: boolean): void {
    spellType(out, tree, type, bound, false);
}

function spellType(out: mut<Writer>, tree: Tree, type: Type, bound: boolean, inferred: boolean): void {
    const address: uint32 = bound && type.address ? type.letter : 0;
    const content: uint32 = bound && type.content ? type.inside : 0;
    const several: uint32 | null = bound && type.content ? type.names : null;
    render(out, tree, type, new Names(address, content, several, type.permanent, inferred));
}

function render(out: mut<Writer>, tree: Tree, type: Type, names: Names): void {
    const inner = type.inner;
    const extent = type.extent;
    const value = type.constant;
    if (value !== null) {
        const text = numberText(new Literal(type, value), false);
        return out.text(type.name === "i128" || type.name === "u128" ? concat("{ ", concat(text, " }")) : text);
    }
    if (extent !== null && inner !== null) {
        return arrayType(out, tree, tree.types.at(inner), extent, names);
    }
    if ((type.name === "boxed-object" || type.name === "read-object") && inner !== null) {
        const box = type.name === "boxed-object";
        out.text(box ? "::std::boxed::Box<dyn " : "(dyn ");
        render(out, tree, tree.types.at(inner), new Names(0, 0, null, false, names.inferred));
        if (type.lifetimes !== 0) {
            out.text(concat(" + ", names.one()));
        } else if (!box) {
            out.text(" + 'static");
        }
        out.text(box ? ">" : ")");
        return;
    }
    if (type.name === "once" && inner !== null) {
        out.text("impl FnOnce() -> ");
        render(out, tree, tree.types.at(inner), names);
        out.text(" + Send + 'static");
        return;
    }
    if (type.name === "copied-bound" && inner !== null) {
        out.text(concat("&", concat(names.address === 0 ? "'a" : lifetimeName(names.address), " ")));
        render(out, tree, tree.types.at(inner), names.inside());
        return;
    }
    if (type.name === "slice" && inner !== null) {
        out.text("[");
        render(out, tree, tree.types.at(inner), names);
        out.text("]");
        return;
    }
    if ((type.name === "optional-ref" || type.name === "optional-bound") && inner !== null) {
        const target = tree.types.at(inner).inner;
        const bound = type.name === "optional-bound";
        out.text(bound ? "Option<&'a " : "Option<&");
        if (target !== null) {
            render(
                out,
                tree,
                tree.types.at(target),
                bound ? new Names(1, 1, null, false, names.inferred) : new Names(0, 0, null, false, names.inferred),
            );
        }
        out.text(">");
        return;
    }
    const name = type.name === "borrowed-local" ? "tsonic_runtime::Borrowed" : type.name;
    if (out.surface && sequenceAlias(out, tree, type)) {
        return;
    }
    const application = type.application;
    if (!out.surface && application !== null) {
        appendRow(out.parts.applications, application);
        out.path(application);
        const parameters = namedArguments(tree, type, names);
        if (parameters !== "") {
            out.text(concat(parameters, ">"));
        }
        return;
    }
    const spelling = out.surface ? published(tree, name) : name;
    const tied = type.name === "&'a" || type.name === "&'a mut";
    const reference = tied || type.name === "&" || type.name === "&mut";
    if (names.address !== 0 && type.name === "&") {
        out.text(concat("&", lifetimeName(names.address)));
    } else if (names.address !== 0 && type.name === "&mut") {
        out.text(concat("&", concat(lifetimeName(names.address), " mut")));
    } else {
        out.path(spelling);
    }
    const actuals = type.actuals;
    if (type.readFields && actuals !== null) {
        out.text("<");
        for (let i: uint32 = 0; i < actuals.count; i += 1) {
            if (i !== 0) {
                out.text(", ");
            }
            const field = tree.types.at(tree.types.item(actuals, i));
            render(out, tree, field, names.field(tree, field));
        }
        out.text(">");
        return;
    }
    const prefix = namedArguments(tree, type, names);
    if (actuals !== null) {
        typeArguments(out, tree, actuals, names.inferred, prefix);
        return;
    }
    if (prefix !== "") {
        out.text(concat(prefix, ">"));
    }
    if (inner === null) {
        return;
    }
    const inside = reference ? names.inside() : names;
    if (type.name === "borrowed-local") {
        out.text(concat("<", concat(names.one(), ", ")));
    } else if (type.name === "tsonic_runtime::Borrowed") {
        out.text("<'a, ");
    } else {
        out.text(reference ? (type.name === "&" && names.address === 0 ? "" : " ") : "<");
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

function inputs(out: mut<Writer>, tree: Tree, row: Arrow, names: boolean, wildcard: boolean): void {
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (names || i !== 0) {
            out.text(", ");
        }
        if (wildcard) {
            out.text("_: ");
        } else if (names) {
            out.text(concat("a", concat(decimal(i), ": ")));
        }
        const type = tree.types.at(tree.types.item(row.inputs, i));
        const group = type.inner;
        if (names && i === 0 && row.scoped && group !== null) {
            out.text(concat("&", concat(tree.types.at(group).name, "<'scope, '_>")));
        } else {
            inputType(out, tree, type);
        }
    }
}

function result(out: mut<Writer>, tree: Tree, row: Arrow): void {
    out.text(row.form.plain ? ") -> " : ") -> Result<");
    printType(out, tree, row.result);
    if (!row.form.plain) {
        out.text(", ");
        out.path("tsonic_runtime::Failure");
        out.text(">");
    }
}

function signature(out: mut<Writer>, tree: Tree, row: Arrow): void {
    inputs(out, tree, row, false, false);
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
        out.text(executor === null ? "E: " : "E: for<'ctx> ");
        out.path("tsonic_runtime::Step");
        out.text("<");
        out.path(queue);
        if (executor !== null) {
            out.text(concat(", &'ctx ", executor));
        }
        out.text(">");
        return;
    }
    out.text("E: ");
    out.path(executor === null ? "tsonic_runtime::TryRelease" : "tsonic_runtime::TryReleaseWith");
    if (executor !== null) {
        out.text(concat("<", concat(executor, ">")));
    }
}

function environmentEnd(out: mut<Writer>, form: ArrowForm): void {
    out.text("fn end(self: Box<Self>");
    const executor = form.executor;
    if (form.recursive) {
        out.text(", steps: &mut ");
        out.path("tsonic_runtime::Steps");
        out.text("<");
        out.path(queueName(form.group));
        if (executor !== null) {
            out.text(concat(", &", executor));
        }
        out.text(">");
    } else if (executor !== null) {
        out.text(concat(", executor: &", executor));
    }
    out.text(") -> Result<(), ");
    out.path("tsonic_runtime::Failure");
    out.text(">");
}

function bindingTrait(out: mut<Writer>, tree: Tree, row: Arrow): void {
    const name = concat("Bound_", row.name);
    out.text(concat("pub trait ", name));
    const input = row.form.consumes ? "(self: Box<Self>" : "(&self";
    const receiver = concat(generics(row.result), input);
    out.text(concat(" { fn call", receiver));
    inputs(out, tree, row, true, false);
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
    inputs(out, tree, row, true, false);
    result(out, tree, row);
    out.text(" { ");
    invoke(out, row.inputs.count, row.form.consumes ? "(self.1)(self.0" : "(self.1)(&self.0", true);
    out.text(" } ");
    environmentEnd(out, row.form);
    if (row.form.recursive) {
        out.text(" { ");
        out.path("tsonic_runtime::Step::step");
        out.text("(self.0, steps) } }");
    } else {
        out.text(
            row.form.executor === null ? " { self.0.try_release() } }" : " { self.0.try_release_with(executor) } }",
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
        out.line();
        out.text(concat("Self::", source.variant));
        out.text("(function) => ");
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
        out.text(",");
    }
}

function caseType(out: mut<Writer>, item: ClosureCase): void {
    out.text(item.name);
    out.text(item.local ? "(" : "(Box<");
    out.text(item.name);
    if (item.borrowed) {
        out.text("<'env>");
    }
    out.text(item.local ? ")" : ">)");
}

function caseCall(out: mut<Writer>, item: ClosureCase): void {
    const entry = item.entry;
    out.text(concat("Self::", item.name));
    out.text("(environment) => ");
    const producer = is<TaskStart>(entry.effect);
    if (!entry.form.plain || producer) {
        openCall(out, entry.effect);
    }
    out.path(entry.path);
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
    out.line();
    out.text(concat("Self::", item.name));
    out.text("(environment) => ");
    if (form.recursive) {
        out.path("tsonic_runtime::Step::step");
        out.text("(");
    } else {
        endCall(out, true, form.executor !== null);
    }
    out.text(item.local ? "environment" : "*environment");
    if (form.recursive) {
        out.text(", ");
        out.steps();
        out.text(")");
    } else {
        endTail(out, form.executor !== null);
    }
    out.text(",");
}

function endCases(out: mut<Writer>, tree: Tree, row: Arrow): void {
    const path = concat("crate::tsonic_types::", row.name);

    out.text("match self {");
    out.depth += 1;
    for (let i: uint32 = 0; i < row.suppliers.count; i += 1) {
        const source = tree.suppliers.at(tree.suppliers.item(row.suppliers, i));
        out.line();
        out.text(concat("Self::", source.variant));
        if (source.form.pointer) {
            out.text("(_function) => Ok(()),");
            continue;
        }
        out.text("(f) => ");
        const sourceGroup = source.form.group;
        const group = row.form.group;
        if (group !== null && sourceGroup !== null && sourceGroup === group) {
            out.path("tsonic_runtime::Step::step");
            out.text("(f, ");
            out.steps();
            out.text("),");
        } else {
            endCall(out, true, source.form.executor !== null);
            out.text("f");
            endTail(out, source.form.executor !== null);
            out.text(",");
        }
    }
    if (row.form.mixed) {
        out.line();
        out.text("Self::Independent(end) => end(false),");
    }
    for (let i = row.firstCase; i < row.afterCases; i += 1) {
        caseEnd(out, tree.closures.row(i));
    }
    if (row.form.bound) {
        out.line();
        out.text("Self::Bound(f) => f.end(");
        if (row.form.recursive) {
            out.steps();
        } else if (row.form.executor !== null) {
            out.executor();
        }
        out.text("),");
    }
    if (tree.usage.hasPlain(path)) {
        out.line();
        out.text("Self::Plain(_function) => Ok(()),");
    }
    if (tree.usage.constructs(path)) {
        out.line();
        out.text("Self::Stored(callback) => { drop(callback); Ok(()) },");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
}

function endArrow(out: mut<Writer>, tree: Tree, row: Arrow): void {
    const executor = row.form.executor;
    const owner = row.form.borrowed ? concat(row.name, "<'_>") : row.name;
    const count = row.suppliers.count + (row.afterCases - row.firstCase);
    const manual = count !== 0 || row.form.bound || row.form.mixed;
    if (row.form.recursive) {
        const step = stepOwner(tree, row.name, row.form.borrowed ? 1 : 0, row.form.group, false);
        stepHeader(out, tree, step, new ReleaseForm(true, executor, false, false), row.form.group);
    } else {
        releaseHeader(out, owner, new ReleaseForm(true, executor, false, count <= smallRelease));
        out.text(" ");
    }
    endCases(out, tree, row);
    if (row.form.recursive) {
        endStep(out);
    } else {
        out.text(" } }");
        out.endExecutor();
    }
    releaseHeader(out, owner, new ReleaseForm(false, executor, false, true));
    if (manual) {
        endCall(out, true, executor !== null);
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
    const callable = tree.usage.invokes(path);
    const shared = tree.usage.invokesShared(path);
    if (row.form.bound) {
        bindingTrait(out, tree, row);
    }
    out.text("pub enum ");
    out.text(row.name);
    if (row.form.borrowed) {
        out.text("<'env>");
    }
    out.text(" {");
    out.depth += 1;
    if (tree.usage.hasPlain(path)) {
        out.line();
        out.text(concat("Plain(", concat(quantifier(row.result), "fn(")));
        signature(out, tree, row);
        out.text("),");
    }
    const bounds = concat(row.form.sent ? " + Send" : "", row.form.sync ? " + Sync" : "");
    const close = concat(bounds, ">),");
    for (let i = row.firstCase; i < row.afterCases; i += 1) {
        out.line();
        caseType(out, tree.closures.row(i));
        out.text(",");
    }
    for (let i: uint32 = 0; i < row.suppliers.count; i += 1) {
        const source = tree.suppliers.at(tree.suppliers.item(row.suppliers, i));
        out.line();
        out.text(concat(source.variant, "("));
        out.text(concat(source.name, source.form.borrowed ? "<'env>)," : "),"));
    }
    if (row.form.mixed) {
        out.line();
        out.text("Independent(Box<dyn FnOnce(bool) -> Result<(), ");
        out.path("tsonic_runtime::Failure");
        out.text(">");
        out.text(close);
    }
    if (stored) {
        // A value that is stored and never called has no reader.
        out.line();
        out.text("Stored(Box<dyn ");
        out.text(quantifier(row.result));
        out.text(row.form.consumes ? "FnOnce(" : "Fn(");
        signature(out, tree, row);
        out.text(close);
    }
    if (row.form.bound) {
        out.line();
        out.text(concat("Bound(Box<dyn Bound_", concat(row.name, close)));
    }
    out.depth -= 1;
    out.line();
    out.text("}");
    out.line();
    if (!stored && !callable && !shared && !row.form.bound && !row.form.mixed) {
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
        out.text("pub fn into_independent(self) -> Box<dyn FnOnce(bool) -> Result<(), ");
        out.path("tsonic_runtime::Failure");
        out.text(">");
        out.text(bounds);
        out.text("> { let Self::Independent(job) = self else { unreachable!() }; job }");
        out.line();
    }
    if (callable) {
        storedCall(out, tree, row, stored, false);
    }
    if (shared || (callable && row.form.exclusive && !row.form.consumes)) {
        if (callable) {
            out.line();
        }
        storedCall(out, tree, row, stored, true);
    }
    out.text(" }");
    out.line();
    endArrow(out, tree, row);
}

// The captured loans of a scope body outlive the region of its group.
function callLifetimes(row: Arrow): string {
    if (!row.scoped) {
        return generics(row.result);
    }
    let names = "<'scope";
    for (let i: uint32 = 0; row.result.bound && i < row.result.declared; i += 1) {
        names = concat(names, concat(", ", lifetimeName(i + 1)));
    }
    return concat(names, ">");
}

// A shared receiver can only reach closure bodies that read the environment.
function storedCall(out: mut<Writer>, tree: Tree, row: Arrow, stored: boolean, reads: boolean): void {
    out.text(concat(reads ? "pub fn call_ref" : "pub fn call", callLifetimes(row)));
    out.text(reads ? "(&self" : row.form.consumes ? "(self" : row.form.exclusive ? "(&mut self" : "(&self");
    const plain = tree.usage.hasPlain(concat("crate::tsonic_types::", row.name));
    const empty =
        !plain &&
        !stored &&
        !row.form.bound &&
        !row.form.mixed &&
        row.firstCase === row.afterCases &&
        row.suppliers.count === 0;
    inputs(out, tree, row, true, empty);
    result(out, tree, row);
    out.text(row.scoped ? " where 'env: 'scope {" : " {");
    if (empty) {
        out.text(!reads && row.form.consumes ? " match self {} }" : " match *self {} }");
        return;
    }
    out.depth += 1;
    out.line();
    out.text("match self {");
    out.depth += 1;
    if (plain) {
        out.line();
        invoke(out, row.inputs.count, "Self::Plain(f) => f(", false);
        out.text(",");
    }
    suppliedCall(out, tree, row, reads);
    let excluded = false;
    for (let i = row.firstCase; i < row.afterCases; i += 1) {
        const item = tree.closures.row(i);
        if (reads && item.mutates) {
            excluded = true;
        } else {
            out.line();
            caseCall(out, item);
            out.text(",");
        }
    }
    if (stored) {
        out.line();
        invoke(out, row.inputs.count, "Self::Stored(f) => f(", false);
        out.text(",");
    }
    if (row.form.bound) {
        out.line();
        invoke(out, row.inputs.count, "Self::Bound(f) => f.call(", false);
        out.text(",");
    }
    if (row.form.mixed && !reads) {
        out.line();
        out.text("Self::Independent(job) => job(true)");
        if (row.form.plain) {
            out.text('.expect("infallible independent invocation")');
        }
        out.text(",");
    }
    if (excluded || (reads && row.form.mixed)) {
        out.line();
        out.text("_ => unreachable!(),");
    }
    for (let depth: uint32 = 0; depth < 2; depth += 1) {
        out.depth -= 1;
        out.line();
        out.text("}");
    }
}

export function arrowType(out: mut<Writer>, tree: Tree, row: Arrow): void {
    const path = concat("crate::tsonic_types::", row.name);
    if (
        !tree.usage.names(path) &&
        !tree.usage.constructs(path) &&
        !tree.usage.invokes(path) &&
        !tree.usage.invokesShared(path)
    ) {
        return;
    }
    if (!row.form.pointer) {
        return storedArrow(out, tree, row);
    }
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
        return out.path(row.path);
    }
    adapterInputs(out, row);
    if (!direct) {
        openCall(out, effect);
    }
    out.path(row.path);
    out.text("(");
    adapterArguments(out, row, false);
    if (!direct) {
        closeCall(out, effect, lastArgument(row));
        if (row.form.plain) {
            out.text('.expect("fresh task cannot fail before admission")');
        }
    }
}

export function jobStart(out: mut<Writer>, consuming: boolean, exclusive: boolean): void {
    const action = consuming ? "consuming(" : exclusive ? "exclusive(" : "new(";
    out.path("tsonic_runtime::scope::Job");
    out.text(concat("::", action));
}

export function jobCall(out: mut<Writer>, row: JobValue): void {
    const worker = row.worker;
    out.text(", |job| ");
    if (worker !== null) {
        openCall(out, row.fails);
        routinePath(out, worker);
        out.text("(job)");
        closeCall(out, row.fails, null);
    } else {
        const call = row.form.pointer ? "job()" : "job.call()";
        out.text(row.form.plain ? concat("{ ", concat(call, "; Ok(()) }")) : call);
    }
    if (row.form.pointer) {
        out.text(", |_| Ok(()))");
    } else {
        out.text(", ");
        out.path("tsonic_runtime::TryRelease::try_release");
        out.text(")");
    }
}

export function jobEnd(out: mut<Writer>, row: FunctionValue, capture: Captured | null): void {
    out.text(capture === null ? ", |_| " : ", |environment| ");
    openCall(out, row.effect);
    out.path(row.path);
    out.text(capture === null ? "()" : "(environment)");
    closeCall(out, row.effect, null);
    if (capture === null) {
        out.text(", |()| Ok(()))");
    } else {
        out.text(", ");
        out.path("tsonic_runtime::TryRelease::try_release");
        out.text(")");
    }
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

export function published(tree: Tree, name: string): string {
    for (let i: uint32 = 0; i < tree.publicNames.count(); i += 1) {
        const row = tree.publicNames.row(i);
        if (name === row.target) {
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
    out.path(completion ? "tsonic_runtime::task::started_with" : "tsonic_runtime::task::started");
    out.text("(");
    if (completion) {
        out.path("tsonic_runtime::native_future");
        out.text("(");
    }
}

// A fallible table can contain a plain implementation.
export function callResult(out: mut<Writer>, fails: boolean | null, propagate: boolean): void {
    if (fails === null) {
        return;
    }
    if (!fails) {
        out.text('.expect("verified infallible call")');
    } else if (propagate) {
        out.text("?");
    }
}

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
        out.text(", { let executor = ");
        if (executor === null) {
            out.executorName();
        } else {
            out.text(executor);
        }
        out.text(".clone(); move |value| ");
        out.path("tsonic_runtime::TryReleaseWith::try_release_with");
        out.text("(value, &executor) }");
    } else if (release === 2) {
        out.text(", ");
        out.path("tsonic_runtime::TryRelease::try_release");
    } else if (release === 1) {
        out.text(", |value| { ");
        out.path("tsonic_runtime::Release::release");
        out.text("(value); Ok(()) }");
    } else {
        out.text(", |_| Ok(())");
    }
}

export function taskResult(out: mut<Writer>, release: uint32, executor: string | null): void {
    releaseArgument(out, release, executor);
    out.text(")");
}

// The waiting frame owns its executor for longer than this result, so the function borrows it.
export function heldResult(out: mut<Writer>, release: uint32): void {
    if (release === 3) {
        out.text(", |value| ");
        out.path("tsonic_runtime::TryReleaseWith::try_release_with");
        out.text("(value, ");
        out.executor();
        out.text("))");
    } else {
        taskResult(out, release, null);
    }
    out.text(".await");
}
