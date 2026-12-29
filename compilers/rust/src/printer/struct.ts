import { TaskStart } from "../tree/expression.js";
import { is, type mut, type uint32 } from "@platform/core";
import { cleanupBody, descent, structureStep } from "./release/step.js";
import { endCall, endTail, header, releaseHeader } from "./release/header.js";
import { concat, decimal } from "../platform/format.js";
import { type Cleanup, Descent, NativeDrop, type SliceView, type Struct, type Trait } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import { attributes } from "./attributes.js";
import { sequence } from "./statement.js";
import { functionSpelling, mixedCase, typeSpelling } from "./names.js";
import { closeCall, openCall, printType } from "./types.js";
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
        typeSpelling(out, name);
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
    if (row.form.copies.allowed) {
        out.text(row.form.copies.bits ? "#[derive(Clone, Copy)]" : "#[derive(Clone)]");
        out.line();
    }
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        const word = fieldWord(tree, row, i);
        if (!mixedCase(word)) {
            continue;
        }
        functionSpelling(out, word);
        break;
    }
    typeSpelling(out, row.name);
    out.text("pub struct ");
    out.text(row.name);
    if (row.form.lifetime) {
        out.text("<'a>");
    }
    if (row.fields.count === 0 && !row.form.identity) {
        out.text(";");
    } else {
        fields(out, tree, row);
    }
    const access = row.form.access;
    if (access !== null) {
        record(out, tree, row, access);
    }
    marker(out, tree, row, true);
    marker(out, tree, row, false);
    releaseImpl(out, tree, row.form.lifetime ? concat(row.name, "<'_>") : row.name, row.release);
}

function marker(out: mut<Writer>, tree: Tree, row: Struct, send: boolean): void {
    const conditions = send ? row.send : row.sync;
    if (conditions === null) {
        return;
    }
    out.line();
    out.text("// SAFETY: the class author guarantees this capability under the stated conditions.");
    out.line();
    out.text(send ? "unsafe impl core::marker::Send for " : "unsafe impl core::marker::Sync for ");
    out.text(row.name);
    for (let i: uint32 = 0; i < conditions.count; i += 1) {
        const bound = tree.predicates.at(tree.predicates.item(conditions, i));
        out.text(i === 0 ? " where " : ", ");
        printType(out, tree, bound.type);
        out.text(bound.send ? ": core::marker::Send" : ": core::marker::Sync");
    }
    out.text(" {}");
}

function fieldWord(tree: Tree, row: Struct, index: uint32): string {
    const first = row.form.words;
    return first === null ? concat("field", decimal(index)) : tree.fields.row(first + index);
}

function fields(out: mut<Writer>, tree: Tree, row: Struct): void {
    out.text(" {");
    out.depth += 1;
    if (row.fields.count === 0) {
        out.line();
        out.text("#[allow(dead_code)] pub(crate) empty: u8,");
    } else if (row.form.identity) {
        out.line();
        out.text("#[allow(dead_code)] pub(crate) ts0_stride: [core::mem::MaybeUninit<u8>; (core::mem::size_of::<(");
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
        out.text("#[allow(dead_code)] pub(crate) ");
        out.text(word);
        out.text(": ");
        if (wrapper === null) {
            printType(out, tree, tree.types.at(tree.types.item(row.fields, logical)));
        } else {
            out.text(wrapper);
        }
        out.text(",");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
}

function releaseImpl(out: mut<Writer>, tree: Tree, name: string, release: Cleanup | NativeDrop | Descent | null): void {
    if (release === null) {
        return;
    }
    if (is<NativeDrop>(release)) {
        out.line();
        out.text("impl Drop for ");
        out.text(name);
        out.text(" { fn drop(&mut self) {");
        out.depth += 1;
        out.line();
        sequence(out, tree, release.actions);
        out.depth -= 1;
        out.line();
        out.text("} }");
        out.line();
        out.text("impl tsonic_runtime::Release for ");
        out.text(name);
        out.text(" { fn release(self) { drop(self) } }");
        return;
    }
    if (is<Descent>(release)) {
        return descent(out, tree, name, release);
    }
    if (release.recursive) {
        return structureStep(out, tree, name, release);
    }
    releaseHeader(out, name, release.fails, release.executor, release.changes);
    out.depth += 1;
    out.line();
    cleanupBody(out, tree, release);
    out.depth -= 1;
    out.line();
    out.text("} }");
}

function method(out: mut<Writer>, tree: Tree, row: Trait, i: uint32, dispatch: boolean): void {
    const item = tree.methods.at(tree.methods.item(row.methods, i));
    const call = item.call;
    out.line();
    out.text(dispatch ? "pub(crate) unsafe fn call_" : "fn call_");
    out.text(decimal(i));
    out.text(item.receiver === "owned" ? "(self: Box<Self>" : item.receiver === "mut" ? "(&mut self" : "(&self");
    for (let n: uint32 = 0; n < item.inputs.count; n += 1) {
        out.text(!dispatch && call !== null && n >= call.count ? ", _a" : ", a");
        out.text(decimal(n));
        out.text(": ");
        printType(out, tree, tree.types.at(tree.types.item(item.inputs, n)));
    }
    out.text(item.plain ? ") -> " : ") -> Result<");
    printType(out, tree, item.result);
    if (!item.plain) {
        out.text(", tsonic_runtime::Failure>");
    }
    if (dispatch) {
        out.text(" { match *self { ");
        for (let arm: uint32 = 0; arm < 2; arm += 1) {
            out.text(arm === 0 ? "Self::Object(p) => " : "Self::Slice(p) => ");
            out.text(row.name);
            out.text("::call_");
            out.text(decimal(i));
            out.text("(unsafe { &*p }");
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
    if (call.contract) {
        out.text("unsafe { ");
    }
    out.text(call.path);
    out.text(item.receiver === "owned" && !call.forwarded ? "(*self" : "(self");
    for (let n: uint32 = 0; n < call.count; n += 1) {
        out.text(", a");
        out.text(decimal(n));
        const effect = call.effect;
        if (is<TaskStart>(effect) && effect.caller && n + 1 === call.count) {
            out.text(".clone()");
        }
    }
    out.text(")");
    if (call.contract) {
        out.text(" }");
    }
    if (!item.plain) {
        closeCall(out, call.effect);
    }
    out.text(" }");
}

export function trait(out: mut<Writer>, tree: Tree, row: Trait): void {
    const type = row.concrete;
    if (type === null) {
        typeSpelling(out, row.name);
    }
    if (row.trusted && type === null) {
        out.text("/// # Safety");
        out.line();
        out.text("/// Preserve loan origins, validity and exclusive access for all stored and returned addresses.");
        out.line();
    }
    if (row.trusted) {
        out.text(type === null ? "pub unsafe trait " : "unsafe impl ");
    } else {
        out.text(type === null ? "pub trait " : "impl ");
    }
    out.text(row.name);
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
    }
    out.text(" {");
    out.depth += 1;
    for (let i: uint32 = 0; i < row.methods.count; i += 1) {
        method(out, tree, row, i, false);
    }
    out.line();
    interfaceEnd(out, row);
}

function interfaceEnd(out: mut<Writer>, row: Trait): void {
    const type = row.concrete;
    const executor = row.end.executor;
    out.text("fn end(self: Box<Self>");
    if (row.end.walk) {
        out.text(
            type === null || row.end.visit || row.end.forwards
                ? ", steps: &mut tsonic_runtime::Steps"
                : ", _: &mut tsonic_runtime::Steps",
        );
        if (executor !== null) {
            out.text(concat("<&", concat(executor, ">")));
        }
    } else if (executor !== null) {
        out.text(row.end.forwards || type === null ? ", ts0_executor: &" : ", _: &");
        out.text(executor);
    }
    out.text(") -> Result<(), tsonic_runtime::Failure>");
    if (type === null) {
        out.text(";");
    } else if (row.end.visit) {
        out.text(" { steps.boxed(self); Ok(()) }");
    } else if (!row.end.releases) {
        out.text(" { Ok(()) }");
    } else {
        out.text(" { ");
        out.text(endCall(row.end.fails, row.end.forwards));
        out.text("*self");
        if (row.end.walk && row.end.forwards) {
            out.text(", steps.executor())");
        } else {
            out.text(endTail(row.end.forwards));
        }
        out.text(row.end.fails ? " }" : "; Ok(()) }");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
    if (type !== null) {
        return;
    }
    const name = concat("Box<dyn ", concat(row.name, ">"));
    if (row.end.walk) {
        header(out, name, row.end.fails, executor);
        out.text(row.name);
        out.text("::end(unsafe { at.read() }, steps)");
        out.depth -= 1;
        out.line();
    } else {
        releaseHeader(out, name, row.end.fails, executor, false);
        out.text(" ");
        out.text(row.name);
        out.text(executor === null ? "::end(self)" : "::end(self, ts0_executor)");
        if (!row.end.fails) {
            out.text('.expect("infallible interface release")');
        }
    }
    out.text(" } }");
}

export function sliceView(out: mut<Writer>, tree: Tree, row: SliceView): void {
    out.text("#[derive(Clone, Copy)]");
    out.line();
    typeSpelling(out, row.trait.name);
    out.text("pub enum ");
    out.text(row.trait.name);
    out.text("_Read { Object(*const dyn ");
    out.text(row.trait.name);
    out.text("), Slice(*const ");
    printType(out, tree, row.slice);
    out.text(") }");
    out.line();
    out.text("impl ");
    out.text(row.trait.name);
    out.text("_Read {");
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
        const word = fieldWord(tree, row, i);
        functionSpelling(out, word);
        out.text(word);
        out.text(": ");
        printType(out, tree, tree.types.at(tree.types.item(row.fields, i)));
        out.text(",");
    }
    out.text(") -> Self { Self");
    if (row.fields.count !== 0) {
        out.text(" { ");
    }
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        out.text(fieldWord(tree, row, i));
        out.text(",");
    }
    out.text(row.fields.count === 0 ? " }" : " } }");
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        out.line();
        functionSpelling(out, tree.getters.row(first + i));
        out.text("pub fn get_");
        out.text(tree.getters.row(first + i));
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
