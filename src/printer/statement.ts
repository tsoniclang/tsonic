import { Literal } from "../tree/literal.js";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { decimal } from "../platform/format.js";
import type { Block } from "../tree/block.js";
import { decompose } from "./parts.js";
import { quote } from "./words.js";
import { PinnedTask, Grow, Group, CatchError, Selection, Installed, FilledObject, Offer, Request, Delivery, End, ErrorValue, Finish, Defer, Attempt, Cases, Decompose, Pair, Finalized, Pause, Resume, Storage, Destroy, Guarded, Handled, EmptyObject, Initialize, Hold, Assign, Branch, Declare, Evaluate, Jump, ReadNext, Repeat, Return, type Statement, Store } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { Parameter } from "../tree/type.js";
import { printType } from "./types.js";
import { rawPlace } from "./access.js";
import { expression, plain, printExpression, taskResult } from "./code.js";
import { binding } from "./names.js";
import type { Writer } from "./writer.js";

export function parameter(out: mut<Writer>, tree: Tree, row: Parameter): void {
    out.text("mut ");
    out.text(binding(tree, row.name));
    out.text(": ");
    printType(out, tree, row.type);
}

export function block(out: mut<Writer>, tree: Tree, body: Block): void {
    out.text("{");
    out.depth += 1;
    for (let i: uint32 = 0; i < body.count; i += 1) {
        out.line();
        statement(out, tree, tree.statement(body, i));
    }
    out.depth -= 1;
    out.line();
    out.text("}");
}

export function statement(out: mut<Writer>, tree: Tree, row: Statement): void {
    if (is<PinnedTask>(row)) return pinned(out, tree, row);
    if (is<Grow>(row)) return grow(out, tree, row);
    if (is<ReadNext>(row)) return readNext(out, tree, row);
    if (is<Group>(row)) return sequence(out, tree, row.body);
    if (is<CatchError>(row)) return caught(out, row);
    if (is<Offer | Request | Delivery>(row)) return suspension(out, tree, row);
    if (is<End>(row)) return end(out, tree, row);
    if (is<Finish>(row)) return finish(out, tree, row);
    if (is<Finalized>(row)) return finalized(out, tree, row);
    if (is<Cases>(row)) return cases(out, tree, row);
    if (is<Pause>(row)) return pause(out, row);
    if (is<Handled>(row)) return handled(out, tree, row);
    if (is<Selection>(row)) return selectElement(out, tree, row, null);
    if (is<Guarded>(row)) return guarded(out, tree, row);
    if (is<ErrorValue>(row)) {
        out.text("let error = ");
        expression(out, tree, row.value);
        out.text(";");
        return;
    }
    if (is<Defer>(row)) {
        out.text("unsafe { steps.");
        out.text(row.method);
        out.text("(&raw mut (*at).field");
        out.text(decimal(row.position));
        out.text(") }");
    } else if (is<Attempt>(row)) collecting(out, tree, row);
    else if (is<Installed | FilledObject>(row)) install(out, tree, row);
    else if (is<Decompose>(row)) decompose(out, tree, row);
    else if (is<Storage | Destroy | EmptyObject | Initialize>(row)) initialize(out, tree, row);
    else if (is<Declare>(row)) {
        if (tree.inlined(row.variable.name)) return;
        out.text("let ");
        parameter(out, tree, row.variable);
    } else if (is<Store>(row)) store(out, tree, row);
    else if (is<Pair>(row)) {
        pair(out, tree, row);
        expression(out, tree, row.value);
    } else if (is<Hold>(row)) hold(out, tree, row);
    else if (is<Assign>(row)) {
        const manual = tree.bindings.at(row.target).manual;
        if (manual) out.text("unsafe { ");
        out.text(binding(tree, row.target));
        out.text(manual ? ".write(" : " = ");
        expression(out, tree, row.value);
        if (manual) out.text(") }");
    } else if (is<Evaluate>(row)) expression(out, tree, row.value);
    else if (is<Return>(row)) returned(out, tree, row);
    else if (is<Branch>(row)) return branch(out, tree, row);
    else if (is<Repeat>(row)) return repeat(out, tree, row);
    else if (is<Jump>(row)) {
        out.text(row.target);
        out.text(decimal(row.label));
    }
    out.text(";");
}

function hold(out: mut<Writer>, tree: Tree, row: Hold): void {
    out.text("let ");
    out.text(binding(tree, row.target));
    out.text(" = ");
    expression(out, tree, row.value);
}

function destroy(out: mut<Writer>, tree: Tree, row: Destroy): void {
    // A plain release can specialize to Copy. A scoped binding moves a place
    // and runs any native destructor here, including on a resumed exit.
    out.text(row.native ? "{ let _released = " : "tsonic_runtime::Release::release(");
    expression(out, tree, row.value);
    out.text(row.native ? "; }" : ")");
}

export function sequence(out: mut<Writer>, tree: Tree, rows: Block): void {
    for (let i: uint32 = 0; i < rows.count; i += 1) {
        statement(out, tree, tree.statement(rows, i));
        out.line();
    }
}

function guarded(out: mut<Writer>, tree: Tree, row: Guarded): void {
    const action = tree.statementAt(row.action);
    if (is<Selection>(action)) return selectElement(out, tree, action, row.failed);
    if (!is<Assign>(action) && !is<Pair>(action) && !is<Evaluate>(action)) {
        throw new Error("A failure edge requires a fallible action");
    }
    const manual = row.completes && is<Assign>(action) && tree.bindings.at(action.target).manual;
    if (row.completes && is<Pair>(action)) pair(out, tree, action);
    if (row.completes && is<Assign>(action)) {
        if (manual) out.text("unsafe { ");
        out.text(binding(tree, action.target));
        out.text(manual ? ".write(" : " = ");
    }
    out.text("match ");
    printExpression(out, tree, is<Assign>(action) ? action.value : is<Pair>(action) ? action.value : action.value, false);
    out.text(row.completes ? " { Ok(value) => value, Err(error) => " : " { Ok(_) => unreachable!(), Err(error) => ");
    block(out, tree, row.failed);
    out.text(manual ? " }) };" : " };");
}

function storage(out: mut<Writer>, tree: Tree, row: Storage): void {
    const name = binding(tree, row.variable.name);
    out.text("let mut space");
    out.text(name);
    out.text(" = tsonic_runtime::Space::<");
    printType(out, tree, row.variable.type);
    out.text(">::new();");
    out.line();
    if (row.input) {
        out.text("space");
        out.text(name);
        out.text(".fill(");
        out.text(name);
        out.text(");");
        out.line();
    }
    out.text("let ");
    out.text(name);
    out.text(" = space");
    out.text(name);
    out.text(".at()");
    guardFields(out, name, tree.bindings.at(row.variable.name).guarded);
}

function readNext(out: mut<Writer>, tree: Tree, row: ReadNext): void {
    out.text(binding(tree, row.target));
    out.text(" = match iter");
    out.text(decimal(row.request));
    out.text(".next() {");
    out.depth += 1;
    out.line();
    if (row.item === "element") out.text("Some((at, _)) => at as u32,");
    else if (row.item === "entry") out.text("Some((at, _, _)) => at,");
    else if (row.item === "scalar") out.text("Some(ch) => u32::from(ch),");
    else throw new Error("Unknown iterator item");
    out.line();
    out.text("None => ");
    block(out, tree, row.exhausted);
    out.depth -= 1;
    out.line();
    out.text("};");
}

function repeat(out: mut<Writer>, tree: Tree, row: Repeat): void {
    const scan = row.traversal;
    if (scan !== null) {
        out.text("let mut iter");
        out.text(decimal(scan.request));
        out.text(" = ");
        expression(out, tree, scan.iterator);
        out.text(";");
        out.line();
    }
    out.text("'outer");
    out.text(decimal(row.label));
    out.text(": loop {");
    out.depth += 1;
    out.line();
    out.text("'step");
    out.text(decimal(row.label));
    out.text(": ");
    block(out, tree, row.body);
    out.line();
    block(out, tree, row.step);
    out.depth -= 1;
    out.line();
    out.text("}");
}

// A labeled block returns the error by value. Only the protected body
// targets this handler. Its catch block inherits the enclosing target.
function handled(out: mut<Writer>, tree: Tree, row: Handled): void {
    const label = decimal(row.error.position);
    if (row.completes) {
        out.text("'done");
        out.text(label);
        out.text(": ");
    }
    out.text("{");
    out.depth += 1;
    out.line();
    out.text(binding(tree, row.error));
    out.text(" = 'catch");
    out.text(label);
    out.text(": {");
    out.depth += 1;
    out.line();
    sequence(out, tree, row.body);
    if (row.completes) {
        out.text("break 'done");
        out.text(label);
        out.text(";");
    }
    out.depth -= 1;
    out.line();
    out.text("};");
    out.line();
    sequence(out, tree, row.handler);
    out.depth -= 1;
    out.line();
    out.text("}");
}

function returned(out: mut<Writer>, tree: Tree, row: Return): void {
    out.text("return");
    if (row.failure) out.text(" Err(");
    else if (row.success) out.text(" Ok(");
    const value = row.value;
    if (value === null && row.failure) out.text("error");
    else if (value !== null) {
        if (!row.success && !row.failure) out.text(" ");
        expression(out, tree, value);
    } else if (row.success) out.text("()");
    if (row.success || row.failure) out.text(")");
}

function finalized(out: mut<Writer>, tree: Tree, row: Finalized): void {
    const label = decimal(row.label);
    out.text("let (route");
    out.text(label);
    out.text(", mut pending");
    out.text(label);
    out.text("): (u32, Option<tsonic_runtime::Failure>) = 'finish");
    out.text(label);
    out.text(": ");
    block(out, tree, row.body);
    out.text(";");
    out.line();
    block(out, tree, row.finalizer);
}

function cases(out: mut<Writer>, tree: Tree, row: Cases): void {
    const label = decimal(row.label);
    out.text("match route");
    out.text(label);
    out.text(" {");
    out.depth += 1;
    for (let i: uint32 = 0; i < row.arms.count; i += 1) {
        const arm = tree.statement(row.arms, i);
        if (!is<Resume>(arm)) throw new Error("Expected a waiting arm");
        out.line();
        out.text(decimal(arm.number));
        out.text(" => { ");
        if (arm.error) {
            out.text("let error = pending");
            out.text(label);
            out.text(".take().expect(\"waiting error\"); ");
        }
        sequence(out, tree, arm.body);
        out.text("}");
    }
    out.line();
    out.text("_ => unreachable!(),");
    out.depth -= 1;
    out.line();
    out.text("}");
}

function finish(out: mut<Writer>, tree: Tree, row: Finish): void {
    out.text("return tsonic_runtime::task::Delivery::");
    if (row.closed) out.text(row.failed ? "Closed(Err(error));" : "Closed(Ok(()));");
    else if (row.failed) out.text("Failed(error);");
    else {
        out.text("Delivered(");
        const value = row.value;
        if (value === null) out.text("()");
        else expression(out, tree, value);
        out.text(");");
    }
}

function end(out: mut<Writer>, tree: Tree, row: End): void {
    const value = row.value;
    const failed = row.failed;
    if (failed !== null) out.text("if let Err(error) = ");
    if (value === null) out.text("closed");
    else {
        out.text("tsonic_runtime::TryRelease::try_release(");
        expression(out, tree, value);
        out.text(")");
    }
    if (failed === null) out.text(".expect(\"infallible end\");");
    else {
        out.text(" ");
        block(out, tree, failed);
    }
}

function suspension(out: mut<Writer>, tree: Tree, row: Offer | Request | Delivery): void {
    if (is<Offer>(row)) return offer(out, tree, row);
    if (is<Request>(row)) return request(out, tree, row);
    delivery(out, tree, row);
}

function offer(out: mut<Writer>, tree: Tree, row: Offer): void {
    const value = row.value;
    if (value === null) out.text("match items.start()");
    else {
        out.text("match items.give(");
        expression(out, tree, value);
        if (row.release === 2) out.text(", tsonic_runtime::TryRelease::try_release)");
        else if (row.release === 1) out.text(", |item| { tsonic_runtime::Release::release(item); Ok(()) })");
        else out.text(", |_| Ok(()))");
    }
    out.text(".await {");
    out.depth += 1;
    out.line();
    out.text("tsonic_runtime::task::Delivery::Delivered(()) => (),");
    out.line();
    out.text("tsonic_runtime::task::Delivery::Failed(_) => unreachable!(),");
    out.line();
    out.text("tsonic_runtime::task::Delivery::Closed(closed) => ");
    failureExit(out, tree, row.closed);
    out.depth -= 1;
    out.line();
    out.text("};");
}

function request(out: mut<Writer>, tree: Tree, row: Request): void {
    const name = binding(tree, row.source);
    const target = binding(tree, row.target);
    out.text("match ");
    out.text(name);
    out.text(".take().unwrap()");
    out.text(row.waits ? ".next().await {" : ".next() {");
    out.depth += 1;
    out.line();
    out.text("tsonic_runtime::sequence::Advance::Item(rest, value) => {");
    out.depth += 1;
    out.line();
    out.text(name);
    out.text(" = Some(rest);");
    out.line();
    const held = tree.bindings.at(row.target).manual;
    if (held) out.text("unsafe { ");
    out.text(target);
    out.text(held ? ".write(value) };" : " = value;");
    out.depth -= 1;
    out.line();
    out.text("},");
    out.line();
    out.text("tsonic_runtime::sequence::Advance::Exhausted => ");
    block(out, tree, row.exits.exhausted);
    out.text(",");
    out.line();
    out.text("tsonic_runtime::sequence::Advance::Failed(error) => ");
    failureExit(out, tree, row.exits.failed);
    out.text(",");
    out.line();
    out.text("tsonic_runtime::sequence::Advance::Closed(closed) => ");
    failureExit(out, tree, row.exits.closed);
    out.depth -= 1;
    out.line();
    out.text("}");
}

function delivery(out: mut<Writer>, tree: Tree, row: Delivery): void {
    const target = row.target;
    const manual = target !== null && tree.bindings.at(target).manual;
    if (target !== null) {
        if (manual) out.text("unsafe { ");
        out.text(binding(tree, target));
        out.text(manual ? ".write(" : " = ");
    }
    out.text("match ");
    expression(out, tree, row.task);
    out.text(row.ready ? ".wait() {" : ".wait().await {");
    out.depth += 1;
    out.line();
    out.text("tsonic_runtime::task::Delivery::Delivered(value) => value,");
    out.line();
    out.text("tsonic_runtime::task::Delivery::Failed(error) => ");
    failureExit(out, tree, row.failed);
    out.text(",");
    out.line();
    out.text("tsonic_runtime::task::Delivery::Closed(closed) => ");
    failureExit(out, tree, row.closed);
    out.depth -= 1;
    out.line();
    out.text(manual ? "}) };" : "};");
}

function pair(out: mut<Writer>, tree: Tree, row: Pair): void {
    out.text("(");
    out.text(binding(tree, row.first));
    out.text(", ");
    out.text(binding(tree, row.second));
    out.text(") = ");
}

function collecting(out: mut<Writer>, tree: Tree, row: Attempt): void {
    out.text("tsonic_runtime::remember(&mut cleanup, ");
    if (!row.hook) out.text("tsonic_runtime::TryRelease::try_release(");
    expression(out, tree, row.value);
    out.text(row.hook ? ")" : "))");
}

function initialize(out: mut<Writer>, tree: Tree, row: Storage | Destroy | EmptyObject | Initialize): void {
    if (is<Storage>(row)) storage(out, tree, row);
    else if (is<Destroy>(row)) {
        destroy(out, tree, row);
    } else if (is<EmptyObject>(row)) {
        out.text("unsafe { (*");
        out.text(binding(tree, row.name));
        out.text(").empty = 0 }");
    } else if (is<Initialize>(row)) {
        out.text("unsafe { (&raw mut ");
        plain(out, tree, row.place, true);
        out.text(").write(");
        expression(out, tree, row.value);
        out.text(") }");
    }
}

// Rust checks initialization on both edges of even a literal if.
// A literal has no effects and the verifier may have omitted the other arm.
function branch(out: mut<Writer>, tree: Tree, row: Branch): void {
    const test = tree.expressions.at(row.test);
    if (is<Literal>(test) && test.type.name === "bool") {
        return block(out, tree, test.low === 0 ? row.no : row.yes);
    }
    out.text("if ");
    expression(out, tree, row.test);
    out.text(" ");
    block(out, tree, row.yes);
    out.text(" else ");
    block(out, tree, row.no);
}

function guardFields(out: mut<Writer>, name: string, count: uint32): void {
    if (count === 0) return;
    out.text(";");
    out.line();
    out.text("let mut fields");
    out.text(name);
    out.text(" = tsonic_runtime::Fields::<");
    out.text(decimal(count));
    out.text(">::new()");
}

function install(out: mut<Writer>, tree: Tree, row: Installed | FilledObject): void {
    if (is<FilledObject>(row)) {
        out.text("fields");
        out.text(binding(tree, row.owner));
        out.text(".complete()");
        return;
    }
    out.text("unsafe { fields");
    out.text(binding(tree, row.owner));
    out.text(".write(");
    out.text(decimal(row.position));
    out.text(", &raw mut ");
    plain(out, tree, row.place, true);
    out.text(", ");
    expression(out, tree, row.value);
    out.text(") }");
}

function failureExit(out: mut<Writer>, tree: Tree, failed: Block | null): void {
    if (failed === null) out.text("unreachable!()");
    else block(out, tree, failed);
}

function selectElement(out: mut<Writer>, tree: Tree, row: Selection, failed: Block | null): void {
    out.text("let Some(");
    out.text(binding(tree, row.target));
    out.text(") = ");
    const element = row.element;
    const raw = rawPlace(tree, element.list);
    if (raw) out.text("(unsafe { ");
    out.text(element.mutable ? "(&mut " : "(&");
    plain(out, tree, element.list, true);
    out.text(element.mutable ? ").get_mut(" : ").get(");
    expression(out, tree, element.index);
    out.text(" as usize)");
    if (raw) out.text(" })");
    out.text(" else { let error = tsonic_runtime::fault::bounds(");
    quote(out, row.site);
    out.text("); ");
    failureExit(out, tree, failed);
    out.text(" };");
}

function store(out: mut<Writer>, tree: Tree, row: Store): void {
    const raw = rawPlace(tree, row.place);
    if (raw) out.text("unsafe { ");
    plain(out, tree, row.place, true);
    out.text(" = ");
    expression(out, tree, row.value);
    if (raw) out.text(" }");
}

function pause(out: mut<Writer>, row: Pause): void {
    out.text("break 'finish");
    out.text(decimal(row.target));
    out.text(" (");
    out.text(decimal(row.number));
    out.text(row.failure ? "u32, Some(error));" : "u32, None);");
}

function caught(out: mut<Writer>, row: CatchError): void {
    out.text("break 'catch");
    out.text(decimal(row.target.position));
    out.text(" error;");
}

function grow(out: mut<Writer>, tree: Tree, row: Grow): void {
    const active = row.active;
    if (active !== null) {
        out.text("if ");
        out.text(binding(tree, active.name));
        out.text(" == ");
        out.text(decimal(active.source));
        out.text(" ");
    }
    out.text("{ let (");
    const tag = row.tag;
    if (tag === null) out.text("prefix, suffix");
    else {
        if (tag.optional) out.text("Some(");
        out.text(tag.path);
        out.text(tag.optional ? "(prefix)), Some(" : "(prefix), ");
        out.text(tag.path);
        out.text(tag.optional ? "(suffix))" : "(suffix)");
    }
    out.text(") = (");
    expression(out, tree, row.target);
    out.text(", ");
    expression(out, tree, row.suffix);
    out.text(tag === null ? "); " : ") else { unreachable!() }; ");
    if (row.list) out.text("tsonic_runtime::list::spread_list(prefix, 0, core::mem::take(suffix)); ");
    else out.text("tsonic_runtime::words::extend(&*suffix, prefix); ");
    out.text("core::mem::swap(prefix, suffix); }");
}

function pinned(out: mut<Writer>, tree: Tree, row: PinnedTask): void {
    const future = row.future;
    const index = decimal(row.target.position);
    if (future === null) {
        out.text("let mut pin");
        out.text(index);
        out.text(" = core::pin::pin!(None);");
        return;
    }
    const manual = tree.bindings.at(row.target).manual;
    if (manual) out.text("unsafe { ");
    out.text(binding(tree, row.target));
    out.text(manual ? ".write(" : " = ");
    if (row.ready) out.text("tsonic_runtime::task::ready(");
    else {
        out.text("tsonic_runtime::task::local(&mut pin");
        out.text(index);
        out.text(", ");
    }
    expression(out, tree, future);
    taskResult(out, row.release, null, row.ready);
    if (manual) out.text(") }");
    out.text(";");
}
