import {
    Storage,
    Allocate,
    Capacity,
    Put,
    Read,
    Edit,
    Take,
    End,
    Transfer,
    Slide,
    Free,
    Interior,
    Enclose,
    Open,
    Exclusive,
    Access,
    Atomic,
    Init,
    Load,
    Store,
    Exchange,
    CompareExchange,
    ListAction,
    Len,
    Push,
    Insert,
    Append,
    AppendOwned,
    Pop,
    Remove,
    Swap,
    Clear,
    Reserve,
    SliceAction,
    PartToChange,
    ScalarUnit,
    CharCode,
    Code8,
    FromCode,
    ErrorAction,
    NativeError,
} from "@core/operations/machine";
import { kindArray } from "@types/domains/domains";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { endCall, endTail } from "../printer/step.js";
import { order } from "../emit/values/shared.js";
import { atomicName } from "../layout/shape.js";
import { atomic, expression } from "../printer/code.js";
import { ioConstructor } from "../printer/foreign.js";
import { narrow, quote } from "../printer/words.js";
import { routinePath } from "../printer/names.js";
import type { Writer } from "../printer/writer.js";
import { AtomicMethod, TextValue } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import type { Instruction } from "./instruction.js";

function input(out: mut<Writer>, tree: Tree, row: Instruction, i: uint32): void {
    expression(out, tree, tree.expressions.item(row.inputs, i));
}

function argumentsTo(out: mut<Writer>, tree: Tree, row: Instruction, place: boolean): void {
    out.text("(");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        input(out, tree, row, i);
    }
    if (place) {
        out.text(", ");
        quote(out, row.place);
    }
    out.text(")");
}

function storage(out: mut<Writer>, tree: Tree, row: Instruction, op: Storage, propagate: boolean): void {
    const a = op.action;
    const end = is<End>(a);
    if (end) {
        out.text(row.element.policy === 0 ? "{ let _ = " : endCall(row.element.policy === 2, row.element.executor));
    }
    const raw = !out.access && !is<Allocate | Capacity | Put | Free>(a);
    if (raw) {
        out.text("unsafe { ");
    }
    if (is<Free>(a)) {
        out.text("drop");
    } else {
        out.text("tsonic_runtime::machine::");
        if (is<Allocate>(a)) {
            out.text("allocate");
        } else if (is<Capacity>(a)) {
            out.text("capacity");
        } else if (is<Put>(a)) {
            out.text("put");
        } else if (is<Read>(a)) {
            out.text("read");
        } else if (is<Edit>(a)) {
            out.text("edit");
        } else if (is<Take | End>(a)) {
            out.text("take");
        } else if (is<Transfer>(a)) {
            out.text("transfer");
        } else if (is<Slide>(a)) {
            out.text("slide");
        }
    }
    argumentsTo(out, tree, row, false);
    if (raw) {
        out.text(" }");
    }
    if (end && row.element.policy === 0) {
        out.text("; }");
    } else if (end) {
        out.text(endTail(row.element.executor));
        if (row.element.policy === 2 && propagate) {
            out.text("?");
        }
    }
}

function cell(out: mut<Writer>, tree: Tree, row: Instruction, op: Interior): void {
    const a = op.action;
    const raw = !out.access && !is<Enclose | Open | Exclusive>(a);
    if (raw) {
        out.text("unsafe { ");
    }
    if (is<Enclose>(a)) {
        out.text("std::cell::UnsafeCell::new");
    } else if (is<Open>(a)) {
        out.text("std::cell::UnsafeCell::into_inner");
    } else if (is<Exclusive>(a)) {
        out.text("std::cell::UnsafeCell::get_mut");
    } else {
        out.text(is<Access>(a) ? "tsonic_runtime::machine::access" : "tsonic_runtime::machine::inspect");
    }
    argumentsTo(out, tree, row, false);
    if (raw) {
        out.text(" }");
    }
}

function word(out: mut<Writer>, tree: Tree, row: Instruction, op: Atomic): void {
    const a = op.action;
    const pointer = row.element.address;
    if (is<Init>(a)) {
        const name = pointer ? "std::sync::atomic::AtomicPtr" : atomicName(row.element.kind);
        if (name === null) {
            throw new Error("Missing atomic type");
        }
        out.text(name);
        out.text("::new(");
        input(out, tree, row, 0);
        out.text(pointer ? ".as_ptr())" : ")");
        return;
    }
    const success = op.order;
    const failure = op.failure;
    if (success === null) {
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
    atomic(
        out,
        tree,
        new AtomicMethod(name, row.inputs, order(success), failure === null ? null : order(failure), pointer),
    );
}

function shrink(out: mut<Writer>, row: Instruction): void {
    if (row.element.policy === 0) {
        return out.text("let _ = ts0_item;");
    }
    const fails = row.element.policy === 2;
    if (fails) {
        out.text("tsonic_runtime::remember(&mut ts0_result, ");
    }
    out.text(endCall(fails, row.element.executor));
    out.text("ts0_item");
    out.text(endTail(row.element.executor));
    out.text(fails ? ");" : ";");
}

function resize(out: mut<Writer>, tree: Tree, row: Instruction, propagate: boolean): void {
    const clone = row.growth;
    if (clone === null && !row.element.executor) {
        const policy = row.element.policy;
        out.text("tsonic_runtime::list::");
        out.text(policy === 2 ? "resize_try" : policy === 1 ? "resize_releasing" : "resize");
        argumentsTo(out, tree, row, false);
        if (policy === 2 && propagate) {
            out.text("?");
        }
        return;
    }
    const fallible = row.element.policy === 2 || (clone !== null && clone.fails);
    out.text("{ let (ts0_items, ts0_n, ts0_value) = ");
    argumentsTo(out, tree, row, false);
    out.text("; ");
    if (fallible) {
        out.text("let mut ts0_result: Result<(), tsonic_runtime::Failure> = Ok(()); ");
    }
    out.text("if (ts0_n as usize) < ts0_items.len() { for ts0_item in ts0_items.drain(ts0_n as usize..).rev() { ");
    shrink(out, row);
    out.text(" } } else { tsonic_runtime::list::reserve(ts0_items, ts0_n); while ts0_items.len() < ts0_n as usize { ");
    out.text("let ts0_next = ");
    if (clone === null) {
        out.text("(*ts0_value).clone()");
    } else {
        if (clone.fails) {
            out.text("match ");
        }
        routinePath(out, clone.routine);
        out.text(clone.executor ? "(ts0_value, ts0_executor)" : "(ts0_value)");
        if (clone.fails) {
            out.text(" { Ok(v) => v, Err(e) => { ts0_result = Err(e); break; } }");
        }
    }
    out.text("; ts0_items.push(ts0_next); } } ");
    if (fallible) {
        out.text("ts0_result");
    }
    out.text(fallible && propagate ? " }?" : " }");
}

function list(out: mut<Writer>, tree: Tree, row: Instruction, op: ListAction, propagate: boolean): void {
    const a = op.action;
    if (is<Len>(a)) {
        out.text("tsonic_runtime::list::count((");
        input(out, tree, row, 0);
        return out.text(").len())");
    }
    if (is<Pop>(a)) {
        out.text("(");
        input(out, tree, row, 0);
        return out.text(").pop()");
    }
    if (is<Reserve>(a)) {
        out.text("{ let (ts0_items, ts0_extra) = ");
        argumentsTo(out, tree, row, false);
        out.text("; let ts0_total = tsonic_runtime::list::count(ts0_items.len()).checked_add(ts0_extra)");
        return out.text(
            ".unwrap_or_else(|| std::process::abort()); tsonic_runtime::list::reserve(ts0_items, ts0_total) }",
        );
    }
    const check = is<Remove | Swap>(a);
    const policy = row.element.policy;
    if (is<Push>(a)) {
        out.text("tsonic_runtime::list::add");
    } else if (is<Insert>(a)) {
        out.text("tsonic_runtime::list::insert");
    } else if (is<Append>(a)) {
        out.text("tsonic_runtime::list::spread_slice");
    } else if (is<AppendOwned>(a)) {
        out.text(
            row.element.kind.same(kindArray)
                ? "tsonic_runtime::list::spread_array"
                : "tsonic_runtime::list::spread_list",
        );
    } else if (is<Remove>(a)) {
        out.text("tsonic_runtime::list::remove");
    } else if (is<Swap>(a)) {
        out.text("tsonic_runtime::list::exchange");
    } else if (is<Clear>(a)) {
        if (row.element.executor) {
            out.text("{ ");
            if (policy === 2) {
                out.text("let mut ts0_result = Ok(()); ");
            }
            out.text("for ts0_item in (");
            input(out, tree, row, 0);
            out.text(").drain(..).rev() { ");
            shrink(out, row);
            out.text(policy === 2 ? " } ts0_result }" : " } }");
            if (propagate && policy === 2) {
                out.text("?");
            }
            return;
        }
        if (policy === 0) {
            out.text("for _ts0_item in (");
            input(out, tree, row, 0);
            return out.text(").drain(..).rev() {}");
        }
        out.text(policy === 2 ? "tsonic_runtime::list::clear_try" : "tsonic_runtime::list::clear_releasing");
    } else {
        return resize(out, tree, row, propagate);
    }
    argumentsTo(out, tree, row, check);
    if (propagate && (check || (is<Clear>(a) && policy === 2))) {
        out.text("?");
    }
}

function slice(out: mut<Writer>, tree: Tree, row: Instruction, op: SliceAction, propagate: boolean): void {
    const count = row.inputs.count;
    out.text("tsonic_runtime::slice::");
    out.text(count === 1 ? "whole" : count === 2 ? "from" : "part");
    if (is<PartToChange>(op.action)) {
        out.text("_mut");
    }
    argumentsTo(out, tree, row, count !== 1);
    if (count !== 1 && propagate) {
        out.text("?");
    }
}

function scalar(out: mut<Writer>, tree: Tree, row: Instruction, op: ScalarUnit, propagate: boolean): void {
    const a = op.action;
    if (is<FromCode>(a)) {
        out.text("char::from_u32(");
        input(out, tree, row, 0);
        out.text(").ok_or_else(|| tsonic_runtime::fault::conversion(");
        quote(out, row.place);
        return out.text(propagate ? "))?" : "))");
    }
    out.text(is<CharCode>(a) ? "(" : "match (");
    input(out, tree, row, 0);
    out.text(")");
    if (is<CharCode>(a)) {
        out.text(" as u32");
    } else {
        narrow(out, is<Code8>(a), row.place, propagate);
    }
}

export function machineExpression(out: mut<Writer>, tree: Tree, row: Instruction, propagate: boolean): void {
    const op = row.operation;
    if (is<Storage>(op)) {
        return storage(out, tree, row, op, propagate);
    }
    if (is<Interior>(op)) {
        return cell(out, tree, row, op);
    }
    if (is<Atomic>(op)) {
        return word(out, tree, row, op);
    }
    if (is<ListAction>(op)) {
        return list(out, tree, row, op, propagate);
    }
    if (is<SliceAction>(op)) {
        return slice(out, tree, row, op, propagate);
    }
    if (is<ScalarUnit>(op)) {
        return scalar(out, tree, row, op, propagate);
    }
    if (is<ErrorAction>(op)) {
        if (is<NativeError>(op.action)) {
            ioConstructor(out);
        } else {
            const value = tree.expressions.at(tree.expressions.item(row.inputs, 0));
            out.text(is<TextValue>(value) ? "tsonic_runtime::literal_failure!" : "tsonic_runtime::Failure::new");
        }
        return argumentsTo(out, tree, row, true);
    }
    out.text("std::mem::replace");
    argumentsTo(out, tree, row, false);
}
