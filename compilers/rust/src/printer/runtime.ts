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
        out.text("unsafe { ");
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
    if (extent !== null && extent === 0) {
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
export function addressStart(out: mut<Writer>, name: string): void {
    if (name === "raw-output") {
        out.path("core::ptr::from_mut");
    }
    if (name === "raw-result" || name === "raw-constant") {
        out.path("core::ptr::NonNull::new");
        out.text("(");
    }
}

export function addressEnd(out: mut<Writer>, name: string): void {
    if (name === "raw-read" || name === "raw-address") {
        out.text(".as_ptr().cast()");
    } else if (name === "raw-write") {
        out.text(".as_mut_ptr().cast()");
    } else if (name === "raw-string") {
        out.text(".as_ptr()");
    } else if (name === "raw-const") {
        out.text(".as_ptr().cast_const().cast()");
    } else if (name === "raw-output") {
        out.text(".cast()");
    } else if (name === "raw-result") {
        out.text(".cast())");
    } else if (name === "raw-constant") {
        out.text(".cast_mut().cast())");
    } else if (name === "raw-store") {
        out.text(".map_or(");
        out.path("core::ptr::null_mut");
        out.text("(), |p| p.as_ptr().cast())");
    } else if (name === "raw-store-const") {
        out.text(".map_or(");
        out.path("core::ptr::null");
        out.text("(), |p| p.as_ptr().cast_const().cast())");
    }
}
