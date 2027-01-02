import { concat, decimal } from "../platform/format.js";
import {
    successOrder,
    Storage,
    Interior,
    Atomic,
    Init,
    Load,
    Store,
    Exchange,
    CompareExchange,
    ListAction,
    SliceAction,
    ScalarUnit,
    scalarCode8,
    ErrorAction,
    errorMessage,
    errorNativeError,
    interiorAccess,
    interiorEnclose,
    interiorExclusive,
    interiorOpen,
    listAppend,
    listAppendOwned,
    listClear,
    listInsert,
    listLen,
    listPop,
    listPush,
    listRemove,
    listReserve,
    listSwap,
    scalarCharCode,
    scalarFromCode,
    slicePartToChange,
    storageAllocate,
    storageCapacity,
    storageEdit,
    storageEnd,
    storageFree,
    storagePut,
    storageRead,
    storageSlide,
    storageTake,
    storageTransfer,
} from "@core/operations/machine";

import { kindArray } from "@types/domains/domains";
import { Error, is, move, type origins, type owned, type mut, type uint32 } from "@platform/core";
import { endCall, endTail } from "./release/header.js";
import { MemoryOrder, relaxed, acquire, release, acquireRelease, sequential } from "@types/builtins/orders";
function order(value: MemoryOrder): string {
    if (value.same(relaxed)) {
        return "Relaxed";
    }
    if (value.same(acquire)) {
        return "Acquire";
    }
    if (value.same(release)) {
        return "Release";
    }
    if (value.same(acquireRelease)) {
        return "AcqRel";
    }
    if (value.same(sequential)) {
        return "SeqCst";
    }
    throw new Error("Invalid checked memory order");
}

import { atomicName } from "../tree/instruction.js";
import type { Id } from "@base/identity/id";
import { atomicEnd } from "./runtime.js";
import { ioConstructor } from "./foreign.js";
import { narrow, quote } from "./words.js";
import { routinePath } from "./names.js";
import type { Writer } from "./writer.js";
import { Character } from "../tree/literal.js";
import { AtomicMethod, Field, Variable, TextValue, type Instruction, type Expression } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";

type Print = (out: mut<Writer>, tree: Tree, id: Id<Expression>) => void;

export function instructionCast(row: Instruction): boolean {
    return is<ScalarUnit>(row.operation) && scalarCharCode.same(row.operation.action);
}

// Machine operands are expressions. The outer printer supplies their recursive operation.
export class MachinePrinter {
    private readonly expression: origins<Print, expression>;
    constructor(expression: owned<Print>) {
        this.expression = move(expression);
    }

    private input(out: mut<Writer>, tree: Tree, row: Instruction, i: uint32): void {
        this.expression(out, tree, tree.expressions.item(row.inputs, i));
    }

    private argumentsTo(out: mut<Writer>, tree: Tree, row: Instruction): void {
        out.text("(");
        for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
            if (i !== 0) {
                out.text(", ");
            }
            this.input(out, tree, row, i);
        }
        out.text(")");
    }

    private storage(out: mut<Writer>, tree: Tree, row: Instruction, op: Storage, propagate: boolean): void {
        const a = op.action;
        const end = storageEnd.same(a);
        if (end) {
            if (row.element.policy === 0) {
                out.text("{ let _ = ");
            } else {
                endCall(out, row.element.policy === 2, row.element.executor);
            }
        }
        this.operands(out, tree, row);
        if (storageFree.same(a)) {
            out.text("drop");
        } else {
            if (storageAllocate.same(a)) {
                out.path("tsonic_runtime::machine::allocate");
            } else if (storageCapacity.same(a)) {
                out.path("tsonic_runtime::machine::capacity");
            } else if (storagePut.same(a)) {
                out.path("tsonic_runtime::machine::put");
            } else if (storageRead.same(a)) {
                out.path("tsonic_runtime::machine::read");
            } else if (storageEdit.same(a)) {
                out.path("tsonic_runtime::machine::edit");
            } else if (storageTake.same(a) || storageEnd.same(a)) {
                out.path("tsonic_runtime::machine::take");
            } else if (storageTransfer.same(a)) {
                out.path("tsonic_runtime::machine::transfer");
            } else if (storageSlide.same(a)) {
                out.path("tsonic_runtime::machine::slide");
            }
        }
        this.finishOperation(out, tree, row);
        if (end && row.element.policy === 0) {
            out.text("; }");
        } else if (end) {
            endTail(out, row.element.executor);
            if (row.element.policy === 2 && propagate) {
                out.text("?");
            }
        }
    }

    private cell(out: mut<Writer>, tree: Tree, row: Instruction, op: Interior): void {
        const a = op.action;
        this.operands(out, tree, row);
        if (interiorEnclose.same(a)) {
            out.path("std::cell::UnsafeCell::new");
        } else if (interiorOpen.same(a)) {
            out.path("std::cell::UnsafeCell::into_inner");
        } else if (interiorExclusive.same(a)) {
            out.path("std::cell::UnsafeCell::get_mut");
        } else {
            out.path(interiorAccess.same(a) ? "tsonic_runtime::machine::access" : "tsonic_runtime::machine::inspect");
        }
        this.finishOperation(out, tree, row);
    }

    private operands(out: mut<Writer>, tree: Tree, row: Instruction): void {
        const premise = row.premise;
        if (premise === null) {
            return;
        }
        out.text("{ let ts0_args = (");
        for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
            this.input(out, tree, row, i);
            out.text(", ");
        }
        out.text("); // SAFETY: ");
        out.text(premise);
        out.line();
        out.text("unsafe { ");
    }

    private finishOperation(out: mut<Writer>, tree: Tree, row: Instruction): void {
        if (row.premise === null) {
            return this.argumentsTo(out, tree, row);
        }
        out.text("(");
        for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
            if (i !== 0) {
                out.text(", ");
            }
            out.text("ts0_args.");
            out.text(decimal(i));
        }
        out.text(") } }");
    }

    private traitMethod(out: mut<Writer>, element: string, method: string): void {
        out.text("<");
        out.text(element);
        out.text(" as ");
        out.path(method === "fetch_add" ? "tsonic_runtime::atomic::FetchAdd" : "tsonic_runtime::atomic::Scalar");
        out.text(">::");
        out.text(method);
    }

    private word(out: mut<Writer>, tree: Tree, row: Instruction, op: Atomic): void {
        const a = op.action;
        const pointer = row.element.address;
        const element = row.element.word;
        if (is<Init>(a)) {
            if (element !== null) {
                this.traitMethod(out, element, "create");
                return this.argumentsTo(out, tree, row);
            }
            const name = pointer ? "std::sync::atomic::AtomicPtr" : atomicName(row.element.kind);
            if (name === null) {
                throw new Error("Missing atomic type");
            }
            out.text(name);
            out.text("::new(");
            this.input(out, tree, row, 0);
            out.text(pointer ? ".as_ptr())" : ")");
            return;
        }
        const success = successOrder(a);
        const failure = is<CompareExchange>(a) ? a.failure : null;
        if (!is<MemoryOrder>(success) || (failure !== null && !is<MemoryOrder>(failure))) {
            throw new Error("Missing atomic order");
        }
        const name = is<Load>(a)
            ? "load"
            : is<Store>(a)
              ? "store"
              : is<Exchange>(a)
                ? "swap"
                : is<CompareExchange>(a)
                  ? "compare_exchange"
                  : "fetch_add";
        const method = new AtomicMethod(
            name,
            row.inputs,
            order(success),
            failure === null ? null : order(failure),
            pointer,
        );
        if (element === null) {
            return this.atomic(out, tree, method);
        }
        this.traitMethod(out, element, name);
        out.text("(&(");
        this.input(out, tree, row, 0);
        out.text("), ");
        for (let i: uint32 = 1; i < row.inputs.count; i += 1) {
            this.input(out, tree, row, i);
            out.text(", ");
        }
        atomicEnd(out, method);
    }

    private shrink(out: mut<Writer>, row: Instruction): void {
        if (row.element.policy === 0) {
            return out.text("let _ = ts0_item;");
        }
        const fails = row.element.policy === 2;
        if (fails) {
            out.path("tsonic_runtime::remember");
            out.text("(&mut ts0_result, ");
        }
        endCall(out, fails, row.element.executor);
        out.text("ts0_item");
        endTail(out, row.element.executor);
        out.text(fails ? ");" : ";");
    }

    private resize(out: mut<Writer>, tree: Tree, row: Instruction, propagate: boolean): void {
        const clone = row.growth;
        if (clone === null && !row.element.executor) {
            const policy = row.element.policy;
            const name = policy === 2 ? "resize_try" : policy === 1 ? "resize_releasing" : "resize";
            out.path(concat("tsonic_runtime::list::", name));
            this.argumentsTo(out, tree, row);
            if (policy === 2 && propagate) {
                out.text("?");
            }
            return;
        }
        const fallible = row.element.policy === 2 || (clone !== null && clone.fails && clone.failure === null);
        out.text("{ let (ts0_items, ts0_n, ts0_value) = ");
        this.argumentsTo(out, tree, row);
        out.text("; ");
        if (fallible) {
            out.text("let mut ts0_result: Result<(), ");
            out.path("tsonic_runtime::Failure");
            out.text("> = Ok(()); ");
        }
        out.text("if (ts0_n as usize) < ts0_items.len() { for ts0_item in ts0_items.drain(ts0_n as usize..).rev() { ");
        this.shrink(out, row);
        out.text(
            " } } else { tsonic_runtime::list::reserve(ts0_items, ts0_n); while ts0_items.len() < ts0_n as usize { ",
        );
        out.text("let ts0_next = ");
        if (clone === null) {
            out.text("(*ts0_value).clone()");
        } else {
            if (clone.fails) {
                out.text("match ");
            }
            // The fill loan is live throughout growth, including each selected clone call.
            routinePath(out, clone.routine);
            out.text("(ts0_value");
            endTail(out, clone.executor);
            if (clone.fails) {
                const failure = clone.failure;
                if (failure === null) {
                    out.text(" { Ok(v) => v, Err(e) => { ts0_result = Err(e); break; } }");
                } else {
                    out.text(" { Ok(v) => v, Err(ts0_error) => ");
                    const blocks = out.blocks;
                    blocks.block(out, tree, failure);
                    out.text(" }");
                }
            }
        }
        out.text("; ts0_items.push(ts0_next); } } ");
        if (fallible) {
            out.text("ts0_result");
        }
        out.text(fallible && propagate ? " }?" : " }");
    }

    private list(out: mut<Writer>, tree: Tree, row: Instruction, op: ListAction, propagate: boolean): void {
        const a = op.action;
        if (listLen.same(a)) {
            out.path("tsonic_runtime::list::count");
            out.text("((");
            this.input(out, tree, row, 0);
            return out.text(").len())");
        }
        if (listPop.same(a)) {
            out.text("(");
            this.input(out, tree, row, 0);
            return out.text(").pop()");
        }
        if (listReserve.same(a)) {
            out.text("{ let (ts0_items, ts0_extra) = ");
            this.argumentsTo(out, tree, row);
            out.text("; let ts0_total = ");
            out.path("tsonic_runtime::list::count");
            out.text("(ts0_items.len()).checked_add(ts0_extra)");
            return out.text(
                ".unwrap_or_else(|| std::process::abort()); tsonic_runtime::list::reserve(ts0_items, ts0_total) }",
            );
        }
        const check = listRemove.same(a) || listSwap.same(a);
        const policy = row.element.policy;
        if (listPush.same(a)) {
            out.path("tsonic_runtime::list::add");
        } else if (listInsert.same(a)) {
            out.path("tsonic_runtime::list::insert");
        } else if (listAppend.same(a)) {
            out.path("tsonic_runtime::list::spread_slice");
        } else if (listAppendOwned.same(a)) {
            out.text(
                row.element.kind.same(kindArray)
                    ? "tsonic_runtime::list::spread_array"
                    : "tsonic_runtime::list::spread_list",
            );
        } else if (listRemove.same(a)) {
            out.path("tsonic_runtime::list::remove");
        } else if (listSwap.same(a)) {
            out.path("tsonic_runtime::list::exchange");
        } else if (listClear.same(a)) {
            if (row.element.executor) {
                out.text("{ ");
                if (policy === 2) {
                    out.text("let mut ts0_result = Ok(()); ");
                }
                out.text("for ts0_item in (");
                this.input(out, tree, row, 0);
                out.text(").drain(..).rev() { ");
                this.shrink(out, row);
                out.text(policy === 2 ? " } ts0_result }" : " } }");
                if (propagate && policy === 2) {
                    out.text("?");
                }
                return;
            }
            if (policy === 0) {
                out.text("for _ts0_item in (");
                this.input(out, tree, row, 0);
                return out.text(").drain(..).rev() {}");
            }
            out.path(policy === 2 ? "tsonic_runtime::list::clear_try" : "tsonic_runtime::list::clear_releasing");
        } else {
            return this.resize(out, tree, row, propagate);
        }
        this.argumentsTo(out, tree, row);
        if (propagate && (check || (listClear.same(a) && policy === 2))) {
            out.text("?");
        }
    }

    private slice(out: mut<Writer>, tree: Tree, row: Instruction, op: SliceAction, propagate: boolean): void {
        const count = row.inputs.count;
        const name = count === 1 ? "whole" : count === 2 ? "from" : "part";
        const path = concat("tsonic_runtime::slice::", name);
        out.path(slicePartToChange.same(op.action) ? concat(path, "_mut") : path);
        this.argumentsTo(out, tree, row);
        if (count !== 1 && propagate) {
            out.text("?");
        }
    }

    private scalar(out: mut<Writer>, tree: Tree, row: Instruction, op: ScalarUnit, propagate: boolean): void {
        const a = op.action;
        if (scalarFromCode.same(a)) {
            out.text("char::from_u32(");
            this.input(out, tree, row, 0);
            out.text(").ok_or_else(|| ");
            out.path("tsonic_runtime::fault::conversion");
            out.text("(");
            return out.text(propagate ? "))?" : "))");
        }
        if (!scalarCharCode.same(a)) {
            out.text("match ");
        }
        const input = tree.expressionAt(tree.expressions.item(row.inputs, 0));
        const grouped = !is<Variable | Field | Character>(input);
        if (grouped) {
            out.text("(");
        }
        this.input(out, tree, row, 0);
        if (grouped) {
            out.text(")");
        }
        if (scalarCharCode.same(a)) {
            out.text(" as u32");
        } else {
            narrow(out, scalarCode8.same(a), propagate);
        }
    }

    instruction(out: mut<Writer>, tree: Tree, row: Instruction, propagate: boolean): void {
        const op = row.operation;
        if (is<Storage>(op)) {
            return this.storage(out, tree, row, op, propagate);
        }
        if (is<Interior>(op)) {
            return this.cell(out, tree, row, op);
        }
        if (is<Atomic>(op)) {
            return this.word(out, tree, row, op);
        }
        if (is<ListAction>(op)) {
            return this.list(out, tree, row, op, propagate);
        }
        if (is<SliceAction>(op)) {
            return this.slice(out, tree, row, op, propagate);
        }
        if (is<ScalarUnit>(op)) {
            return this.scalar(out, tree, row, op, propagate);
        }
        if (is<ErrorAction>(op)) {
            if (errorMessage.same(op.action)) {
                out.path("tsonic_runtime::Failure::message");
                return this.argumentsTo(out, tree, row);
            }
            if (errorNativeError.same(op.action)) {
                ioConstructor(out);
            } else {
                const value = tree.expressionAt(tree.expressions.item(row.inputs, 0));
                if (is<TextValue>(value)) {
                    out.path("tsonic_runtime::literal_failure");
                    out.text("!(");
                    quote(out, value.text);
                    return out.text(")");
                } else {
                    out.path("tsonic_runtime::Failure::language");
                }
            }
            return this.argumentsTo(out, tree, row);
        }
        out.path("std::mem::replace");
        this.argumentsTo(out, tree, row);
    }

    atomic(out: mut<Writer>, tree: Tree, row: AtomicMethod): void {
        if (row.pointer && row.name !== "store") {
            out.path("core::ptr::NonNull::new");
            out.text("(");
        }
        out.text("(");
        this.expression(out, tree, tree.expressions.item(row.inputs, 0));
        out.text(").");
        out.text(row.name);
        out.text("(");
        for (let i: uint32 = 1; i < row.inputs.count; i += 1) {
            if (row.pointer) {
                out.text("(");
            }
            this.expression(out, tree, tree.expressions.item(row.inputs, i));
            if (row.pointer) {
                out.text(").as_ptr()");
            }
            out.text(", ");
        }
        atomicEnd(out, row);
    }
}
