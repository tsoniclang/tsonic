import { is } from "@platform/core";
import {
    type Adjustment,
    BoxOption,
    CloneOption,
    CopyOption,
    LendOption,
    LendTextOption,
    ViewTextOption,
    OwnText,
    OwnTextOption,
    TakeCow,
    RawConst,
    RawConstant,
    RawOutput,
    RawRead,
    RawResult,
    RawStore,
    RawStoreConst,
    RawString,
    RawWrite,
} from "../tree/choices.js";
import { concat } from "../platform/format.js";
import { Error, type mut, type uint32 } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { AtomicMethod, Expression, RuntimeOperation } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import type { Parameter } from "../tree/type.js";
import { binding } from "./names.js";
import { printType } from "./types.js";

import type { Writer } from "./writer.js";

function input(tree: Tree, row: RuntimeOperation, index: uint32): Parameter {
    return tree.parameters.at(tree.parameters.item(row.inputs, index));
}

function argument(tree: Tree, row: RuntimeOperation, index: uint32): string {
    return binding(tree, input(tree, row, index).name);
}

function transfer(out: mut<Writer>, tree: Tree, row: RuntimeOperation): void {
    const first = argument(tree, row, 0);
    if (row.key === "pointer.copyPrefix") {
        out.text("// SAFETY: the source prefix is initialized and disjoint from the exclusive destination.");
        out.line();
        out.text("unsafe { "); // Copy the initialized prefix.
        out.path("core::ptr::copy_nonoverlapping");
        out.text("(");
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
        const name = binding(tree, value.name);
        out.text("// SAFETY: the caller provides one aligned exclusive slot. The value is one complete Plain element.");
        out.line();
        out.text("unsafe { ");
        out.text(first);
        // A Plain element is its bytes. A native struct need not be Copy for that.
        out.text(
            value.type.name === "&"
                ? concat(".write(core::ptr::read(", concat(name, "))"))
                : concat(".write(", concat(name, ")")),
        );
        out.text(" }");
    } else {
        throw new Error("Unknown runtime operation");
    }
}

function address(out: mut<Writer>, tree: Tree, row: RuntimeOperation): void {
    const first = argument(tree, row, 0);
    if (row.key === "pointer.address") {
        out.path("core::ptr::NonNull::from");
        out.text("(");
        out.text(first);
        out.text(").cast()");
    } else if (row.key === "pointer.offset") {
        out.text("// SAFETY: the signed element displacement stays within this allocation or one past.");
        out.line();
        out.text("unsafe { ");
        out.text(first);
        out.text(".offset(");
        out.text(argument(tree, row, 1));
        out.text(" as isize) }");
    } else {
        transfer(out, tree, row);
    }
}

type Write = (out: mut<Writer>, tree: Tree, id: Id<Expression>) => void;

// The zero value is made in place for each element after the exact reservation.
function unfilled(out: mut<Writer>, tree: Tree, row: RuntimeOperation, write: Write): void {
    const zero = row.zero;
    if (zero === null) {
        throw new Error("Missing zero value of an unfilled list");
    }
    out.text("{ let count = ");
    out.text(argument(tree, row, 0));
    out.text(" as usize; let mut items = Vec::new(); ");
    out.text(
        'items.try_reserve_exact(count).map_err(|error| tsonic_runtime::fault::from_native(error, "unfilled"))?; ',
    );
    out.text("items.resize_with(count, || ");
    write(out, tree, zero);
    out.text("); items }");
}

function lanes(out: mut<Writer>, tree: Tree, row: RuntimeOperation): void {
    const first = argument(tree, row, 0);
    if (row.key === "simd.pack" || row.key === "simd.lanes") {
        const read = input(tree, row, 0).type.name === "&";
        out.text(read ? "(*" : "(");
        out.text(first);
        out.text(").into()");
        return;
    }
    if (row.key === "simd.store") {
        out.path("tsonic_runtime::slice::store");
        out.text("(");
        if (input(tree, row, 0).type.name !== "&") {
            out.text("&");
        }
        out.text(first);
        out.text(", ");
        out.text(argument(tree, row, 1));
        out.text(", ");
        out.text(argument(tree, row, 2));
        out.text(")");
        return;
    }
    const result = row.element;
    const extent = result === null ? null : result.extent;
    if (extent !== null && !is<string>(extent) && extent === 0) {
        out.path("tsonic_runtime::Empty::new");
        out.text("()");
        return;
    }
    const gather = row.key === "simd.gather";
    out.path(gather ? "tsonic_runtime::slice::gather" : "tsonic_runtime::slice::load");
    out.text("(");
    out.text(first);
    out.text(", ");
    if (gather && input(tree, row, 1).type.name !== "&") {
        out.text("&");
    }
    out.text(argument(tree, row, 1));
    out.text(")");
}

export function runtimeExpression(out: mut<Writer>, tree: Tree, row: RuntimeOperation, write: Write): void {
    if (
        row.key === "simd.pack" ||
        row.key === "simd.lanes" ||
        row.key === "simd.load" ||
        row.key === "simd.store" ||
        row.key === "simd.gather"
    ) {
        lanes(out, tree, row);
    } else if (row.key === "memory.list") {
        unfilled(out, tree, row, write);
    } else if (row.key === "target.linux") {
        out.text('cfg!(target_os = "linux")');
    } else if (row.key === "task.suspend") {
        out.path("crate::tsonic_driver::suspend");
        out.text("(");
        out.text(argument(tree, row, 0));
        out.text(", ");
        out.text(argument(tree, row, 1));
        // Native inputs are followed by the checked caller.
        if (row.inputs.count === 3) {
            out.text(", None");
        } else {
            out.text(", Some(");
            out.text(argument(tree, row, 2));
            out.text(")");
        }
        out.text(", ");
        out.text(argument(tree, row, row.inputs.count - 1));
        out.text(")?");
    } else if (row.key === "task.background") {
        out.path("crate::tsonic_driver::background");
        out.text("(");
        out.text(argument(tree, row, 0));
        out.text(", ");
        out.text(argument(tree, row, 1));
        out.text(")?");
    } else if (row.key === "failure.claim") {
        out.text("!");
        out.path("std::mem::replace");
        out.text("(&mut ");
        out.text(argument(tree, row, 0));
        out.text(".offered, true)");
    } else if (row.key === "pointer.cast") {
        const element = row.element;
        if (element === null) {
            throw new Error("Missing pointer cast element");
        }
        out.text(argument(tree, row, 0));
        out.text(".cast::<");
        printType(out, tree, element);
        out.text(">()");
    } else {
        address(out, tree, row);
    }
}

export function atomicEnd(out: mut<Writer>, row: AtomicMethod): void {
    out.path(concat("std::sync::atomic::Ordering::", row.success));
    const failure = row.failure;
    if (failure !== null) {
        out.text(", ");
        out.path(concat("std::sync::atomic::Ordering::", failure));
    }
    out.text(")");
    if (row.name === "compare_exchange") {
        out.text(".unwrap_or_else(");
        out.path("core::convert::identity");
        out.text(")");
    }
    if (row.pointer && row.name !== "store") {
        out.text(').expect("non-null atomic pointer")');
    }
}

// Convert precisely at the foreign boundary. NonNull's null niche
// represents absence in both the result and an initialized output slot.
export function adjustmentStart(out: mut<Writer>, name: Adjustment): void {
    if (is<RawOutput>(name)) {
        out.path("core::ptr::from_mut");
    }
    if (is<RawResult>(name) || is<RawConstant>(name)) {
        out.path("core::ptr::NonNull::new");
        out.text("(");
    }
}

export function adjustmentEnd(out: mut<Writer>, name: Adjustment): void {
    if (is<RawRead>(name)) {
        out.text(".as_ptr().cast()");
    } else if (is<RawWrite>(name)) {
        out.text(".as_mut_ptr().cast()");
    } else if (is<RawString>(name)) {
        out.text(".as_ptr()");
    } else if (is<RawConst>(name)) {
        out.text(".as_ptr().cast_const().cast()");
    } else if (is<RawOutput>(name)) {
        out.text(".cast()");
    } else if (is<RawResult>(name)) {
        out.text(".cast())");
    } else if (is<RawConstant>(name)) {
        out.text(".cast_mut().cast())");
    } else if (is<RawStore>(name)) {
        out.text(".map_or(core::ptr::null_mut(), |p| p.as_ptr().cast())");
    } else if (is<RawStoreConst>(name)) {
        out.text(".map_or(core::ptr::null(), |p| p.as_ptr().cast_const().cast())");
    }
    if (is<CloneOption>(name)) {
        out.text(".cloned()");
    } else if (is<ViewTextOption>(name)) {
        out.text(".map(String::as_str)");
    } else if (is<LendTextOption>(name)) {
        out.text(".as_deref()");
    } else if (is<OwnTextOption>(name)) {
        out.text(".map(str::to_owned)");
    } else if (is<LendOption>(name)) {
        out.text(".as_ref()");
    } else if (is<BoxOption>(name)) {
        out.text(".map(");
        out.path("tsonic_runtime::Block::new");
        out.text(")");
    } else if (is<CopyOption>(name)) {
        out.text(".copied()");
    } else if (is<OwnText>(name)) {
        out.text(".to_owned()");
    } else if (is<TakeCow>(name)) {
        out.text(".into_owned()");
    }
}
