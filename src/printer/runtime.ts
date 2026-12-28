import { concat } from "../platform/format.js";
import { Error, type mut, type uint32 } from "@platform/core";
import type { ProcessSlot, RuntimeOperation } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import type { Parameter } from "../tree/type.js";
import { binding } from "./names.js";
import { printType } from "./types.js";
import { quote } from "./words.js";
import type { Writer } from "./writer.js";

function input(tree: Tree, row: RuntimeOperation, index: uint32): Parameter {
    return tree.parameters.at(tree.parameters.item(row.inputs, index));
}

function argument(tree: Tree, row: RuntimeOperation, index: uint32): string {
    return binding(tree, input(tree, row, index).name);
}

function allocation(out: mut<Writer>, tree: Tree, row: RuntimeOperation): void {
    const element = row.element;
    if (element === null) throw new Error("Missing allocation element");
    const release = row.key === "pointer.freeBlock";
    out.text("{ let layout = std::alloc::Layout::array::<");
    printType(out, tree, element);
    out.text(">(");
    out.text(argument(tree, row, release ? 1 : 0));
    if (release) {
        out.text(" as usize).expect(\"original allocation layout\"); if layout.size() != 0 { ");
        out.text("// SAFETY: the caller returns this live allocation once with the original count.");
        out.line();
        out.text("unsafe { std::alloc::dealloc(");
        out.text(argument(tree, row, 0));
        out.text(".as_ptr().cast(), layout) } } }");
    } else {
        out.text(" as usize).map_err(|_| tsonic_runtime::Failure::new(\"Allocation size overflow\".into(), ");
        quote(out, row.site);
        out.text("))?; if layout.size() == 0 { core::ptr::NonNull::dangling() } else { ");
        out.text("// SAFETY: Layout::array checked alignment and extent. The byte count is positive.");
        out.line();
        out.text("core::ptr::NonNull::new(unsafe { std::alloc::alloc(layout) }.cast())");
        out.text(".ok_or_else(|| tsonic_runtime::Failure::new(\"Allocation failed\".into(), ");
        quote(out, row.site);
        out.text("))? } }");
    }
}

function transfer(out: mut<Writer>, tree: Tree, row: RuntimeOperation): void {
    const first = argument(tree, row, 0);
    if (row.key === "pointer.copyPrefix") {
        out.text("// SAFETY: the source prefix is initialized and disjoint from the exclusive destination.");
        out.line();
        out.text("unsafe { core::ptr::copy_nonoverlapping(");
        out.text(argument(tree, row, 1));
        out.text(".as_ptr(), ");
        out.text(first);
        out.text(".as_ptr(), ");
        out.text(argument(tree, row, 2));
        out.text(" as usize) }");
    } else if (row.key === "pointer.read") {
        out.text("// SAFETY: the caller provides one initialized, aligned, readable Plain element.");
        out.line();
        out.text(concat("unsafe { ", concat(first, ".read() }")));
    } else if (row.key === "pointer.write") {
        const value = input(tree, row, 1);
        out.text("{ let value = ");
        if (value.type.name === "&") out.text("*");
        out.text(binding(tree, value.name));
        out.text("; // SAFETY: the caller provides one aligned exclusive slot. The value is complete.");
        out.line();
        out.text("unsafe { ");
        out.text(first);
        out.text(".write(value) } }");
    } else throw new Error("Unknown runtime operation");
}

function address(out: mut<Writer>, tree: Tree, row: RuntimeOperation): void {
    const first = argument(tree, row, 0);
    if (row.key === "pointer.address") {
        out.text("core::ptr::NonNull::from(");
        out.text(first);
        out.text(").cast()");
    } else if (row.key === "pointer.view") {
        out.text("core::ptr::slice_from_raw_parts(");
        out.text(first);
        out.text(".as_ptr(), ");
        out.text(argument(tree, row, 1));
        out.text(" as usize)");
    } else if (row.key === "pointer.edit") {
        out.text("core::ptr::slice_from_raw_parts_mut(");
        out.text(first);
        out.text(".as_ptr().wrapping_add(");
        out.text(argument(tree, row, 1));
        out.text(" as usize), ");
        out.text(argument(tree, row, 2));
        out.text(" as usize)");
    } else if (row.key === "pointer.offset") {
        out.text("// SAFETY: the signed element displacement stays within this allocation or one past.");
        out.line();
        out.text("unsafe { ");
        out.text(first);
        out.text(".offset(");
        out.text(argument(tree, row, 1));
        out.text(" as isize) }");
    } else transfer(out, tree, row);
}

export function runtimeExpression(out: mut<Writer>, tree: Tree, row: RuntimeOperation): void {
    if (row.key === "target.linux") out.text("cfg!(target_os = \"linux\")");
    else if (row.key === "diagnostics.stack") out.text("tsonic_runtime::Text::from(std::backtrace::Backtrace::force_capture().to_string())");
    else if (row.key === "pointer.heapAllocate" || row.key === "pointer.freeBlock") allocation(out, tree, row);
    else if (row.key === "pointer.cast") {
        const element = row.element;
        if (element === null) throw new Error("Missing pointer cast element");
        out.text(argument(tree, row, 0));
        out.text(".cast::<");
        printType(out, tree, element);
        out.text(">()");
    } else address(out, tree, row);
}

export function processStart(out: mut<Writer>, tree: Tree, row: ProcessSlot): void {
    out.text("{ static OWNER: std::sync::OnceLock<");
    printType(out, tree, row.owner);
    out.text("> = std::sync::OnceLock::new(); ");
    out.text("static GATE: std::sync::Mutex<()> = std::sync::Mutex::new(()); ");
    out.text("std::thread_local! { static ACTIVE: std::cell::Cell<bool> = const { std::cell::Cell::new(false) }; } ");
    out.text("let result = if let Some(owner) = OWNER.get() { Ok(owner.clone()) } else if ACTIVE.get() { ");
    out.text("Err(tsonic_runtime::Failure::new(\"Recursive process slot initialization\".into(), ");
    quote(out, row.site);
    out.text(")) } else { let _gate = GATE.lock().unwrap(); ");
    out.text("if let Some(owner) = OWNER.get() { Ok(owner.clone()) } else { ACTIVE.set(true); let attempt = ");
}

export function processEnd(out: mut<Writer>, tree: Tree, row: ProcessSlot): void {
    out.text("; ACTIVE.set(false); attempt.map(|value| OWNER.get_or_init(|| ");
    out.text(row.allocate);
    out.text("(value)).clone()) } }; tsonic_runtime::TryRelease::try_release(");
    out.text(binding(tree, row.factory));
    out.text(")?; result? }");
}
