import {
    closeCall,
    openCall,
    endCall,
    endStep,
    endTail,
    queueName,
    ReleaseForm,
    releaseHeader,
    smallRelease,
    StepOwner,
} from "./release/header.js";
import { expression } from "./code.js";
import { TaskStart } from "../tree/expression.js";
import { type owned, is, type mut, type uint32 } from "@platform/core";
import { cleanupBody, descent, structureStep } from "./release/step.js";
import { concat, decimal } from "../platform/format.js";
import {
    Descent,
    NativeDrop,
    type SliceView,
    type Struct,
    type TypeEnd,
    type ThreadImplementation,
    type Disposal,
    type Trait,
    type TraitEnd,
} from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import { attributes } from "./attributes.js";
import { sequence } from "./statement.js";
import { typeParameters, declarationSite, lifetimePrefix, lifetimeArguments } from "./names.js";
import {
    argumentsOf,
    whereBounds,
    generics,
    inputType,
    printType,
    renderType,
    stepHeader,
    releaseApplication,
} from "./types.js";
import type { Writer } from "./writer.js";

function packed(out: mut<Writer>, tree: Tree, row: Struct): void {
    const plan = row.packing;
    if (plan === null) {
        return;
    }
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        const field = tree.storage.row(plan.first + i);
        const name = field.wrapper;
        if (name === null) {
            continue;
        }
        out.text("#[repr(C, packed(");
        out.text(decimal(plan.cap));
        out.text("))]");
        out.line();
        if (row.form.copies.allowed) {
            out.text("#[derive(Clone, Copy)]");
            out.line();
        }
        out.text("pub(crate) struct ");
        out.text(name);
        out.text("(pub(crate) ");
        printType(out, tree, tree.types.at(tree.types.item(row.fields, field.logical)));
        out.text(");");
        out.line();
    }
    out.text("#[repr(C");
    if (plan.direct || plan.outer !== 0) {
        out.text(plan.direct ? ", packed(" : ", align(");
        out.text(decimal(plan.direct ? plan.cap : plan.outer));
        out.text(")");
    }
    out.text(")]");
    out.line();
}

export function structure(out: mut<Writer>, tree: Tree, row: Struct): void {
    packed(out, tree, row);
    attributes(out, tree, row.attributes, null);
    if (row.form.finish) {
        out.text('#[must_use = "Finish this value exactly once by passing it to a consuming operation."]');
        out.line();
    }
    if (row.form.copies.allowed && row.parameters === null) {
        out.text(row.form.copies.bits ? "#[derive(Clone, Copy)]" : "#[derive(Clone)]");
        out.line();
    }
    // Rust checks field spelling on the enclosing struct.
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        if (fieldCase(out, tree, row, i)) {
            break;
        }
    }
    if (row.form.authored) {
        declarationSite(out, row.name);
    }
    out.text("pub struct ");
    out.text(row.name);
    out.text(typeParameters(tree, row.parameters, lifetimePrefix(row.form.lifetimes, null), true));
    if (row.fields.count === 0 && !row.form.identity && row.marker === null) {
        out.text(";");
    } else {
        fields(out, tree, row);
    }
    if (row.parameters !== null && row.form.copies.allowed) {
        markedCopies(out, tree, row);
    }
    const access = row.form.access;
    if (access !== null) {
        record(out, tree, row, access);
    }
}

function fieldWord(tree: Tree, row: Struct, index: uint32): string {
    return tree.fields.row(row.form.words + index).name;
}

function fieldCase(out: mut<Writer>, tree: Tree, row: Struct, index: uint32): boolean {
    if (tree.fields.row(row.form.words + index).parameter === null) {
        return false;
    }
    out.text("#[allow(non_snake_case)]");
    out.line();
    return true;
}

function fields(out: mut<Writer>, tree: Tree, row: Struct): void {
    out.text(" {");
    out.depth += 1;
    if (row.fields.count === 0 && row.form.identity) {
        out.line();
        out.text("pub(crate) _identity: u8,");
    } else if (row.form.identity) {
        out.line();
        out.text("pub(crate) _ts0_stride: [");
        out.path("core::mem::MaybeUninit");
        out.text("<u8>; (");
        out.path("core::mem::size_of");
        out.text("::<(");
        for (let i: uint32 = 0; i < row.fields.count; i += 1) {
            printType(out, tree, tree.types.at(tree.types.item(row.fields, i)));
            out.text(",");
        }
        out.text(")>() == 0) as usize],");
    }
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        out.line();
        const plan = row.packing;
        const field = plan === null ? null : tree.storage.row(plan.first + i);
        const logical = field === null ? i : field.logical;
        const wrapper = field === null ? null : field.wrapper;
        attributes(out, tree, row.attributes, logical);
        const word = fieldWord(tree, row, logical);
        if (row.form.authored) {
            declarationSite(out, word);
        }
        out.text("pub(crate) ");
        out.text(word);
        out.text(": ");
        if (wrapper === null) {
            renderType(out, tree, tree.types.at(tree.types.item(row.fields, logical)), row.form.lifetimes !== 0);
        } else {
            out.text(wrapper);
        }
        out.text(",");
    }
    const marker = row.marker;
    const phantoms = row.phantoms;
    if (marker !== null && phantoms !== null) {
        out.line();
        out.text("pub(crate) ");
        out.text(marker);
        out.text(": ");
        out.path("core::marker::PhantomData");
        out.text("<fn() -> ");
        if (phantoms.count > 1) {
            out.text("(");
        }
        for (let i: uint32 = 0; i < phantoms.count; i += 1) {
            if (i !== 0) {
                out.text(", ");
            }
            printType(out, tree, tree.types.at(tree.types.item(phantoms, i)));
        }
        if (phantoms.count > 1) {
            out.text(")");
        }
        out.text(">,");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
}

function copyHeader(out: mut<Writer>, tree: Tree, row: Struct, traitName: string, requirement: string): void {
    out.newline();
    out.line();
    out.text("impl");
    out.text(typeParameters(tree, row.parameters, lifetimePrefix(row.form.lifetimes, null), true));
    out.text(" ");
    out.path(traitName);
    out.text(" for ");
    out.text(row.name);
    out.text(typeParameters(tree, row.parameters, lifetimePrefix(row.form.lifetimes, null), false));
    const all = row.parameters;
    const absent = row.phantoms;
    if (all !== null && (absent === null || absent.count < all.count)) {
        for (let i: uint32 = 0; i < row.fields.count; i += 1) {
            out.text(i === 0 ? " where " : ", ");
            renderType(out, tree, tree.types.at(tree.types.item(row.fields, i)), row.form.lifetimes !== 0);
            out.text(": ");
            out.path(requirement);
        }
    }
    out.text(" {");
}

function method(out: mut<Writer>, first: string, body: string): void {
    out.depth += 1;
    out.line();
    out.text(first);
    out.depth += 1;
    out.line();
    out.text(body);
    out.depth -= 1;
    out.line();
    out.text("}");
    out.depth -= 1;
    out.line();
    out.text("}");
}

function markedCopies(out: mut<Writer>, tree: Tree, row: Struct): void {
    const marker = row.marker;
    const bits = row.form.copies.bits;
    if (bits) {
        copyHeader(out, tree, row, "Copy", "Copy");
        out.text("}");
    }
    const markerOnly = row.parameters !== null && row.phantoms !== null && row.phantoms.count === row.parameters.count;
    copyHeader(out, tree, row, "Clone", "Clone");
    if (bits && markerOnly) {
        method(out, "fn clone(&self) -> Self {", "*self");
    } else {
        out.depth += 1;
        out.line();
        out.text("fn clone(&self) -> Self {");
        out.depth += 1;
        out.line();
        out.text("Self {");
        out.depth += 1;
        for (let i: uint32 = 0; i < row.fields.count; i += 1) {
            const field = fieldWord(tree, row, i);
            out.line();
            out.text(field);
            out.text(": Clone::clone(&self.");
            out.text(field);
            out.text("),");
        }
        if (marker !== null) {
            out.line();
            out.text(marker);
            out.text(": ");
            out.path("core::marker::PhantomData");
            out.text(",");
        }
        for (let i: uint32 = 0; i < 3; i += 1) {
            out.depth -= 1;
            out.line();
            out.text("}");
        }
        return;
    }
    if (row.fields.count !== 1 || marker === null) {
        return;
    }
    const value = tree.types.at(tree.types.item(row.fields, 0));
    if (!indexWord(value.name)) {
        return;
    }
    const word = fieldWord(tree, row, 0);
    const field = concat("self.", word);
    copyHeader(out, tree, row, "PartialEq", "PartialEq");
    method(out, "fn eq(&self, other: &Self) -> bool {", concat(field, concat(" == other.", word)));
    copyHeader(out, tree, row, "Eq", "Eq");
    out.text("}");
    copyHeader(out, tree, row, "core::hash::Hash", "core::hash::Hash");
    method(
        out,
        "fn hash<State: core::hash::Hasher>(&self, state: &mut State) {",
        concat("core::hash::Hash::hash(&", concat(field, ", state)")),
    );
    copyHeader(out, tree, row, "core::fmt::Debug", "core::fmt::Debug");
    const label = concat('f.debug_struct("', concat(row.name, '")'));
    const part = concat('.field("', concat(word, '", &'));
    method(
        out,
        "fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {",
        concat(label, concat(part, concat(field, ").finish()"))),
    );
}

function indexWord(name: string): boolean {
    return (
        name === "u8" ||
        name === "u16" ||
        name === "u32" ||
        name === "u64" ||
        name === "u128" ||
        name === "usize" ||
        name === "i8" ||
        name === "i16" ||
        name === "i32" ||
        name === "i64" ||
        name === "i128" ||
        name === "isize"
    );
}

export function releaseImpl(out: mut<Writer>, tree: Tree, row: TypeEnd): void {
    const release = row.release;
    const name = concat(row.name, typeParameters(tree, row.parameters, lifetimePrefix(row.lifetimes, "'_"), false));
    const binders = typeParameters(tree, row.releaseParameters, "", true);
    if (is<NativeDrop>(release)) {
        out.line();
        out.text("impl");
        out.text(binders);
        out.text(" Drop for ");
        out.text(name);
        out.text(" { fn drop(&mut self) {");
        out.depth += 1;
        out.line();
        sequence(out, tree, release.actions);
        const child = release.field;
        if (child !== null) {
            if (release.children) {
                out.text("let mut pending = std::mem::take(&mut self.");
                out.text(child);
                out.text(");");
                out.line();
                out.text("while let Some(mut node) = pending.pop() {");
                out.depth += 1;
                out.line();
                out.text("pending.append(&mut node.");
                out.text(child);
                out.text(");");
            } else {
                out.text("while let Some(mut node) = self.");
                out.text(child);
                out.text(".take() {");
                out.depth += 1;
                out.line();
                out.text("self.");
                out.text(child);
                out.text(" = node.");
                out.text(child);
                out.text(".take();");
            }
            out.depth -= 1;
            out.line();
            out.text("}");
        }
        out.depth -= 1;
        out.line();
        out.text("} }");
        out.line();
        out.text("impl");
        out.text(binders);
        out.text(" ");
        out.path("tsonic_runtime::Release");
        out.text(" for ");
        out.text(name);
        out.text(" { #[inline] fn release(self) { drop(self) } }");
        return;
    }
    if (is<Descent>(release)) {
        return descent(out, tree, name, release);
    }
    if (release.recursive) {
        structureStep(out, tree, row, release);
    } else {
        const small = release.actions.count <= smallRelease;
        let form = new ReleaseForm(release.fails, release.executor, release.changes, small);
        form.binders = binders;
        releaseApplication(out, tree, row, form);
        out.depth += 1;
        out.line();
        cleanupBody(out, tree, release);
        out.depth -= 1;
        out.line();
        out.text("} }");
        out.endExecutor();
    }
    if (release.certain) {
        certainRelease(out, tree, row, release.executor, binders);
    }
}

// The selected end of this value cannot fail, so its one caller that knows this needs no result.
function certainRelease(
    out: mut<Writer>,
    tree: Tree,
    row: TypeEnd,
    executor: string | null,
    binders: owned<string>,
): void {
    let form = new ReleaseForm(false, executor, false, true);
    form.binders = binders;
    releaseApplication(out, tree, row, form);
    endCall(out, true, executor !== null);
    out.text("self");
    endTail(out, executor !== null);
    out.text('.expect("infallible environment release")');
    out.text("} }");
    out.endExecutor();
}

function method(out: mut<Writer>, tree: Tree, row: Trait, i: uint32, dispatch: boolean): void {
    const index = tree.methods.item(row.methods, i);
    const item = tree.methods.at(index);
    const call = item.call;
    out.line();
    const name = item.context;
    const driver = item.executor;
    if (name !== null && driver !== null) {
        const projection = item.projection;
        if (projection === null) {
            contextType(out, name, driver);
        } else {
            out.text(concat("type ", name));
            out.text("<'ctx> = ");
            printType(out, tree, projection);
            out.text(";");
        }
        out.line();
    }
    out.text(dispatch ? "pub(crate) fn " : "fn ");
    out.text(item.name);
    out.text(generics(item.result));
    const associated = item.receiver === "static";
    if (associated) {
        out.text("(");
    } else if (item.receiver === "owned") {
        out.text(row.end === null ? "(self" : "(self: Box<Self>");
    } else {
        out.text(item.borrowsSelf ? "(&'a " : "(&");
        out.text(item.receiver === "mut" ? "mut self" : "self");
    }
    for (let n: uint32 = 0; n < item.inputs.count; n += 1) {
        if (!associated || n !== 0) {
            out.text(", ");
        }
        out.text(!dispatch && call !== null && n >= call.count ? "_a" : "a");
        out.text(decimal(n));
        out.text(": ");
        inputType(out, tree, tree.types.at(tree.types.item(item.inputs, n)));
    }
    if (item.plain && item.result.name === "()") {
        out.text(")");
    } else {
        out.text(item.plain ? ") -> " : ") -> Result<");
        printType(out, tree, item.result);
    }
    if (!item.plain) {
        out.text(", ");
        out.path("tsonic_runtime::Failure");
        out.text(">");
    }
    if (dispatch) {
        out.text(" { match *self { ");
        for (let arm: uint32 = 0; arm < 2; arm += 1) {
            out.text(arm === 0 ? "Self::Object(p) => " : "Self::Slice(p) => ");
            out.text(row.name);
            out.text("::");
            out.text(item.name);
            out.text("(p");
            for (let n: uint32 = 0; n < item.inputs.count; n += 1) {
                out.text(", a");
                out.text(decimal(n));
            }
            out.text("), ");
        }
        out.text("} }");
        return;
    }
    if (call === null) {
        out.text(";");
        return;
    }
    out.text(" { ");
    if (!item.plain) {
        openCall(out, call.effect);
    }
    out.path(call.path);
    out.text("(");
    if (!associated) {
        out.text(row.end !== null && item.receiver === "owned" && !call.forwarded ? "*self" : "self");
    }
    for (let n: uint32 = 0; n < call.count; n += 1) {
        if (!associated || n !== 0) {
            out.text(", ");
        }
        out.text(tree.methodCopies.lookup(index.position, n) !== null ? "*a" : "a");
        out.text(decimal(n));
        const effect = call.effect;
        if (is<TaskStart>(effect) && effect.caller && n + 1 === call.count) {
            out.text(".clone()");
        }
    }
    out.text(")");
    if (!item.plain) {
        closeCall(out, call.effect, call.count === 0 ? null : concat("a", decimal(call.count - 1)));
    }
    out.text(" }");
}

function structural(out: mut<Writer>, tree: Tree, row: Trait): void {
    const question = row.question;
    const args = row.parameters;
    if (question === null || args === null) {
        return;
    }
    const subject = tree.types.at(tree.types.item(args, 0));
    const prefix = concat("crate::tsonic_types::", concat(row.name, "::"));
    const arms = question.arms;
    for (let i: uint32 = 0; i <= question.fields.count; i += 1) {
        const method = i === 0 ? "accepts" : concat("read_", decimal(i - 1));
        if (!tree.usage.names(concat(prefix, method))) {
            continue;
        }
        out.line();
        out.text(concat("fn ", method));
        const constant = arms.count === 0 || (i === 0 && question.complete);
        if (i !== 0) {
            out.text("<'value>");
        }
        out.text(row.concrete !== null && constant ? "(_: &" : "(value: &");
        if (i !== 0) {
            out.text("'value ");
        }
        printType(out, tree, subject);
        out.text(") -> ");
        if (i === 0) {
            out.text("bool");
        } else {
            out.text("Option<&'value ");
            printType(out, tree, tree.types.at(tree.types.item(question.fields, i - 1)));
            out.text(">");
        }
        if (row.concrete === null) {
            out.text(";");
        } else if (arms.count === 0) {
            out.text(i === 0 ? " { false }" : " { None }");
        } else if (i === 0 && question.complete) {
            out.text(" { true }");
        } else {
            out.text(" { match value { ");
            for (let j: uint32 = 0; j < arms.count; j += 1) {
                const arm = tree.tags.at(tree.tags.item(arms, j));
                if (arm.optional) {
                    out.text("Some(");
                }
                if (arm.path !== "") {
                    out.path(arm.path);
                    out.text("(");
                }
                out.text(i === 0 ? "_" : "item");
                if (arm.path !== "") {
                    out.text(")");
                }
                if (arm.optional) {
                    out.text(")");
                }
                if (i === 0) {
                    out.text(" => true, ");
                } else {
                    const read = tree.projections.at(tree.projections.item(question.reads, (i - 1) * arms.count + j));
                    out.text(" => Some(&item.");
                    out.text(read.name);
                    out.text("), ");
                }
            }
            if (!question.complete) {
                out.text(i === 0 ? "_ => false, " : "_ => None, ");
            }
            out.text("} }");
        }
    }
}

function joined(out: mut<Writer>, tree: Tree, row: Trait): void {
    const arms = row.joined;
    if (arms === null) {
        return;
    }
    const payload = row.image;
    out.line();
    out.text("type Payload");
    if (payload !== null) {
        out.text(" = ");
        printType(out, tree, payload);
    }
    out.text(";");
    const prefix = concat("crate::tsonic_types::", concat(row.name, "::"));
    for (let i: uint32 = 0; i < arms.count; i += 1) {
        const arm = tree.variants.at(tree.variants.item(arms, i));
        for (let operation: uint32 = 0; operation < 3; operation += 1) {
            const take = operation === 2;
            const access = operation === 0 ? "read_" : take ? "take_" : "edit_";
            const method = concat(access, decimal(i));
            if (!tree.usage.names(concat(prefix, method))) {
                continue;
            }
            const reference = operation === 0 ? "&" : take ? "" : "&mut ";
            out.line();
            out.text(concat("fn ", method));
            out.text(concat("(value: ", reference));
            out.text(concat("Self::Payload) -> ", reference));
            printType(out, tree, arm.type);
            if (payload === null) {
                out.text(";");
            } else if (arm.name === "") {
                out.text(" { value }");
            } else {
                out.text(" { match value { ");
                out.path(arm.name);
                out.text("(item) => item");
                if (take && arm.recursive) {
                    out.text(".into_inner()");
                }
                out.text(', _ => unreachable!("excluded union arm"), } }');
            }
        }
        const inject = concat("inject_", decimal(i));
        if (tree.usage.names(concat(prefix, inject))) {
            out.line();
            out.text(concat("fn ", inject));
            out.text("(value: ");
            printType(out, tree, arm.type);
            out.text(") -> Self::Payload");
            if (payload === null) {
                out.text(";");
            } else if (arm.name === "") {
                out.text(" { value }");
            } else {
                out.text(" { ");
                out.path(arm.name);
                out.text("(");
                if (arm.recursive) {
                    out.path("tsonic_runtime::Block::new");
                    out.text("(value)");
                } else {
                    out.text("value");
                }
                out.text(") }");
            }
        }
        const test = concat("has_", decimal(i));
        if (tree.usage.names(concat(prefix, test))) {
            out.line();
            out.text(concat("fn ", test));
            out.text(payload !== null && arm.name === "" ? "(_: " : "(value: ");
            out.text("&Self::Payload) -> bool");
            if (payload === null) {
                out.text(";");
            } else if (arm.name === "") {
                out.text(" { true }");
            } else {
                out.text(" { matches!(value, ");
                out.path(arm.name);
                out.text("(_)) }");
            }
        }
    }
}

function contextType(out: mut<Writer>, name: string, executor: string): void {
    out.text(concat("type ", name));
    out.text("<'ctx>: tsonic_runtime::Context<'ctx, ");
    out.path(executor);
    out.text(">;");
}

function disposeMethod(out: mut<Writer>, tree: Tree, row: Trait, action: Disposal): void {
    const args = row.parameters;
    if (args === null) {
        return;
    }
    const declaration = row.concrete === null;
    const driver = action.detach || action.operation > 2;
    out.line();
    if (declaration) {
        contextType(out, "Context", action.executor);
    } else {
        out.text("type Context<'ctx> = ");
        if (driver) {
            out.text("&'ctx ");
            out.path(action.executor);
        } else {
            out.text("()");
        }
        out.text(";");
    }
    out.line();
    if (!declaration) {
        out.text("#[inline] ");
    }
    out.text("fn dispose(value: ");
    printType(out, tree, tree.types.at(tree.types.item(args, 0)));
    out.text(driver || declaration ? ", context: Self::Context<'_>)" : ", _: Self::Context<'_>)");
    if (action.fails) {
        out.text(" -> Result<(), ");
        out.path("tsonic_runtime::Failure");
        out.text(">");
    }
    if (declaration) {
        return out.text(";");
    }
    out.text(" { ");
    const fails = action.operation === 2 || action.operation === 4;
    if (action.detach) {
        out.path("crate::tsonic_driver::detach");
        out.text("(value, context);");
    } else if (action.operation === 0) {
        out.text("let _released = value;");
    } else {
        endCall(out, fails, driver);
        out.text(driver ? "value, context)" : "value)");
        if (!fails) {
            out.text(";");
        }
    }
    out.text(action.fails && !fails ? " Ok(()) }" : " }");
}

export function trait(out: mut<Writer>, tree: Tree, row: Trait): void {
    const disposal = row.disposal;
    const type = row.concrete;
    out.text(type === null ? "pub trait " : "impl ");
    if (row.binders !== null) {
        out.text(typeParameters(tree, row.binders, "", true));
        out.text(" ");
    }
    out.text(row.name);
    const args = row.parameters;
    if (args !== null) {
        if (type === null) {
            out.text(typeParameters(tree, args, "", true));
        } else {
            argumentsOf(out, tree, args, "");
        }
    }
    if (row.send) {
        out.text(": Send");
    }
    if (row.sync) {
        out.text(row.send ? " + Sync" : ": Sync");
    }
    const parents = row.parents;
    if (parents !== null) {
        for (let i: uint32 = 0; i < parents.count; i += 1) {
            out.text(row.send || row.sync || i !== 0 ? " + " : ": ");
            out.text(tree.parents.at(tree.parents.item(parents, i)));
        }
    }
    if (type !== null) {
        out.text(" for ");
        printType(out, tree, type);
        whereBounds(out, tree, row.predicates, 0);
    }
    out.text(" {");
    out.depth += 1;
    joined(out, tree, row);
    structural(out, tree, row);
    if (disposal !== null) {
        disposeMethod(out, tree, row, disposal);
    }
    const family = row.family;
    if (family !== null) {
        out.line();
        out.text("type Of");
        out.text(typeParameters(tree, family, "", true));
        const image = row.image;
        if (image !== null) {
            out.text(" = ");
            printType(out, tree, image);
        }
        out.text(";");
    }
    const constant = row.constantType;
    if (constant !== null) {
        out.line();
        out.text("const VALUE: ");
        printType(out, tree, constant);
        const answer = row.constantValue;
        if (answer !== null) {
            out.text(" = ");
            expression(out, tree, answer);
        }
        out.text(";");
    }
    const view = row.readView;
    if (view !== null) {
        out.line();
        out.text(type === null ? "type View: " : "type View = ");
        printType(out, tree, view);
        out.text(";");
    }
    for (let i: uint32 = 0; i < row.methods.count; i += 1) {
        method(out, tree, row, i, false);
    }
    const end = row.end;
    if (end === null) {
        out.depth -= 1;
        out.line();
        out.text("}");
        return;
    }
    out.line();
    interfaceEnd(out, tree, row, end);
}

function interfaceEnd(out: mut<Writer>, tree: Tree, row: Trait, end: TraitEnd): void {
    const type = row.concrete;
    const executor = end.executor;
    out.text("fn end(self: Box<Self>");
    if (end.walk) {
        out.text(
            type === null || end.visit || end.forwards
                ? ", steps: &mut tsonic_runtime::Steps"
                : ", _: &mut tsonic_runtime::Steps",
        );
        out.text("<");
        out.path(queueName(end.group));
        if (executor !== null) {
            out.text(concat(", &", executor));
        }
        out.text(">");
    } else if (executor !== null) {
        out.text(end.forwards || type === null ? ", executor: &" : ", _: &");
        out.text(executor);
    }
    out.text(") -> Result<(), ");
    out.path("tsonic_runtime::Failure");
    out.text(">");
    if (type === null) {
        out.text(";");
    } else if (end.visit) {
        out.text(" { ");
        out.path("tsonic_runtime::Step::step");
        out.text("(*self, steps) }");
    } else if (!end.releases) {
        out.text(" { Ok(()) }");
    } else {
        out.text(" { ");
        endCall(out, end.fails, end.forwards);
        out.text("*self");
        if (end.walk && end.forwards) {
            out.text(", steps.executor())");
        } else {
            endTail(out, end.forwards);
        }
        out.text(end.fails ? " }" : "; Ok(()) }");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
    if (type !== null) {
        return;
    }
    const name = concat("Box<dyn ", concat(row.name, row.lifetime ? " + '_>" : ">"));
    if (end.walk) {
        stepHeader(
            out,
            tree,
            new StepOwner(name, 0, false, false),
            new ReleaseForm(end.fails, executor, false, false),
            end.group,
        );
        out.text(row.name);
        out.text("::end(self, ");
        out.steps();
        out.text(")");
        endStep(out);
    } else {
        releaseHeader(out, name, new ReleaseForm(end.fails, executor, false, true));
        out.text(" ");
        out.text(row.name);
        out.text("::end(self");
        endTail(out, executor !== null);
        if (!end.fails) {
            out.text('.expect("infallible interface release")');
        }
        out.text(" } }");
        out.endExecutor();
    }
}

export function sliceView(out: mut<Writer>, tree: Tree, row: SliceView): void {
    out.text("#[derive(Clone, Copy)]");
    out.line();
    out.text("pub enum ");
    out.text(row.trait.name);
    out.text("_Read<'loan> { Object(&'loan dyn ");
    out.text(row.trait.name);
    out.text("), Slice(&'loan ");
    printType(out, tree, row.slice);
    out.text(") }");
    out.line();
    out.text("impl ");
    out.text(row.trait.name);
    out.text("_Read<'_> {");
    out.depth += 1;
    for (let i: uint32 = 0; i < row.trait.methods.count; i += 1) {
        method(out, tree, row.trait, i, true);
    }
    out.depth -= 1;
    out.line();
    out.text("}");
}

// A structural record has no constructor invariant. Keep the physical
// fields private and expose the source fields through shared reads.
function record(out: mut<Writer>, tree: Tree, row: Struct, first: uint32): void {
    out.line();
    out.text("impl ");
    out.text(row.name);
    out.text(" {");
    out.depth += 1;
    out.line();
    out.text("pub fn new(");
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        const field = tree.fields.row(row.form.words + i);
        out.text(field.parameter ?? field.name);
        out.text(": ");
        printType(out, tree, tree.types.at(tree.types.item(row.fields, i)));
        out.text(",");
    }
    out.text(") -> Self { Self");
    if (row.fields.count !== 0) {
        out.text(" { ");
    }
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        const field = tree.fields.row(row.form.words + i);
        out.text(field.name);
        const parameter = field.parameter;
        if (parameter !== null) {
            out.text(": ");
            out.text(parameter);
        }
        out.text(",");
    }
    out.text(row.fields.count === 0 ? " }" : " } }");
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        out.line();
        fieldCase(out, tree, row, i);
        const getter = tree.getters.row(first + i);
        out.text("pub fn ");
        out.text(getter);
        out.text("(&self) -> &");
        printType(out, tree, tree.types.at(tree.types.item(row.fields, i)));
        out.text(" { &self.");
        out.text(fieldWord(tree, row, i));
        out.text(" }");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
}

export function threadImplementation(out: mut<Writer>, tree: Tree, row: ThreadImplementation): void {
    const capability = row.send ? "Send" : "Sync";
    out.text("// SAFETY: the class promises ");
    out.text(capability);
    out.text(" for its fields and methods.");
    out.line();
    out.text("unsafe impl ");
    out.text(capability);
    out.text(" for ");
    out.text(row.name);
    const actuals = row.arguments;
    if (actuals === null) {
        out.text(lifetimeArguments(row.lifetimes, "'_"));
    } else {
        argumentsOf(out, tree, actuals, lifetimePrefix(row.lifetimes, "'_"));
    }
    for (let i: uint32 = 0; i < row.conditions.count; i += 1) {
        const condition = tree.conditions.at(tree.conditions.item(row.conditions, i));
        out.text(i === 0 ? " where " : ", ");
        printType(out, tree, tree.types.at(condition.type));
        out.text(condition.send ? ": Send" : ": Sync");
    }
    out.text(" {}");
    out.line();
}
