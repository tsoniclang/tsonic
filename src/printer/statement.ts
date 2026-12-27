import { Literal } from "../tree/literal.js";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { decimal } from "../platform/format.js";
import type { Block } from "../tree/block.js";
import { decompose } from "./parts.js";
import { quote } from "./words.js";
import { Selection, Installed, FilledObject, CloseRoute, Defer, Collect, OnError, Attempt, Offer, ReadItem, Decompose, Pair, Finalized, Pause, Resume, Storage, Destroy, Guarded, Handled, Construction, Initialize, Assign, Branch, Declare, Evaluate, Jump, Repeat, Return, type Statement, Store } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { Parameter } from "../tree/type.js";
import { printType } from "./types.js";
import { rawPlace } from "./access.js";
import { expression, plain, printExpression } from "./code.js";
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
    if (is<CloseRoute>(row)) return closeRoute(out, tree, row);
    if (is<Finalized>(row)) return finalized(out, tree, row);
    if (is<Resume>(row)) {
        out.text(decimal(row.number));
        out.text(" => ");
        block(out, tree, row.body);
        return;
    }
    if (is<Pause>(row)) return pause(out, tree, row);
    if (is<Handled>(row)) return handled(out, tree, row);
    if (is<Selection>(row)) return selectElement(out, tree, row, null);
    if (is<Guarded>(row)) return guarded(out, tree, row);
    if (is<ReadItem>(row)) return readItem(out, tree, row, null);
    if (is<Offer>(row)) return offer(out, tree, row, null);
    if (is<OnError>(row)) return onError(out, tree, row);
    if (is<Defer>(row)) {
        out.text("unsafe { steps.");
        out.text(row.method);
        out.text("(&raw mut (*at).field");
        out.text(decimal(row.position));
        out.text(") }");
    } else if (is<Collect | Attempt>(row)) collecting(out, tree, row);
    else if (is<Installed | FilledObject>(row)) install(out, tree, row);
    else if (is<Decompose>(row)) decompose(out, tree, row);
    else if (is<Storage | Destroy | Construction | Initialize>(row)) initialize(out, tree, row);
    else if (is<Declare>(row)) {
        if (tree.namesPlace(row.variable.name)) return;
        out.text("let ");
        parameter(out, tree, row.variable);
    } else if (is<Store>(row)) store(out, tree, row);
    else if (is<Pair>(row)) {
        pair(out, tree, row);
        expression(out, tree, row.value);
    } else if (is<Assign>(row)) {
        const manual = tree.bindings.at(row.target).manual;
        if (manual) out.text("unsafe { ");
        out.text(binding(tree, row.target));
        out.text(manual ? ".write(" : " = ");
        expression(out, tree, row.value);
        if (manual) out.text(") }");
    } else if (is<Evaluate>(row)) expression(out, tree, row.value);
    else if (is<Return>(row)) {
        returned(out, tree, row);
    } else if (is<Branch>(row)) {
        branch(out, tree, row);
        return;
    } else if (is<Repeat>(row)) {
        repeat(out, tree, row);
        return;
    } else if (is<Jump>(row)) {
        out.text(row.target);
        out.text(decimal(row.label));
    }
    out.text(";");
}

function construction(out: mut<Writer>, tree: Tree, row: Construction): void {
    const name = binding(tree, row.name);
    out.text("let mut space");
    out.text(name);
    out.text(" = tsonic_runtime::Space::<");
    out.text(row.type);
    out.text(">::new();");
    out.line();
    out.text("let ");
    out.text(name);
    out.text(" = space");
    out.text(name);
    out.text(".at()");
    guardFields(out, name, tree.bindings.at(row.name).guarded);
    if (row.empty) {
        out.text(";");
        out.line();
        out.text("unsafe { (*");
        out.text(name);
        out.text(").empty = 0 }");
    }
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
    sequence(out, tree, row.before);
    const id = row.action;
    if (id !== null) {
        const action = tree.statementAt(id);
        if (is<Selection>(action)) selectElement(out, tree, action, row.failed);
        else if (is<Offer>(action)) offer(out, tree, action, row.failed);
        else if (row.failed.count === 0 && (!row.fallible || out.handler === "")) statement(out, tree, action);
        else if (is<ReadItem>(action)) readItem(out, tree, action, row.failed);
        else if (is<Assign>(action) || is<Pair>(action) || is<Evaluate>(action)) {
            if (is<Pair>(action)) pair(out, tree, action);
            if (is<Assign>(action)) {
                if (tree.bindings.at(action.target).manual) out.text("unsafe { ");
                out.text(binding(tree, action.target));
                out.text(tree.bindings.at(action.target).manual ? ".write(" : " = ");
            }
            out.text("match ");
            printExpression(out, tree, is<Assign>(action) ? action.value : is<Pair>(action) ? action.value : action.value, false);
            out.text(" { Ok(value) => value, Err(error) => {");
            out.depth += 1;
            out.line();
            failureExit(out, tree, row.failed);
            out.depth -= 1;
            out.line();
            out.text(is<Assign>(action) && tree.bindings.at(action.target).manual ? "} }) };" : "} };");
        } else throw new Error("A failure edge requires a fallible action");
    }
    const after = row.after;
    if (after !== null && after.count !== 0) {
        out.line();
        sequence(out, tree, after);
    }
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

function repeat(out: mut<Writer>, tree: Tree, row: Repeat): void {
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
    const outer = out.handler;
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
    out.handler = label;
    sequence(out, tree, row.body);
    out.handler = outer;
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
    if (row.failure && out.handler !== "") {
        const thrown = row.value;
        if (thrown === null) throw new Error("Missing thrown error");
        out.text("break 'catch");
        handlerName(out);
        out.text(" ");
        expression(out, tree, thrown);
        return;
    }
    out.text("return");
    if (row.failure) out.text(" Err(");
    else if (row.success) out.text(" Ok(");
    const value = row.value;
    if (value !== null) {
        if (!row.success && !row.failure) out.text(" ");
        expression(out, tree, value);
    } else if (row.success) out.text("()");
    if (row.success || row.failure) out.text(")");
}

function pending(out: mut<Writer>, tree: Tree, row: Pause): void {
    const value = row.thrown;
    const source = row.source;
    if (value !== null) expression(out, tree, value);
    else if (source === null) out.text("error");
    else {
        out.text("pending");
        out.text(decimal(source));
        out.text(".take().expect(\"pending failure\")");
    }
}

function pause(out: mut<Writer>, tree: Tree, row: Pause): void {
    const target = row.target;
    if (target === null) {
        if (out.handler !== "") {
            out.text("break 'catch");
            handlerName(out);
            out.text(" ");
            pending(out, tree, row);
            out.text(";");
        } else {
            out.text("return Err(");
            pending(out, tree, row);
            out.text(");");
        }
        return;
    }
    if (row.failure) {
        out.text("pending");
        out.text(decimal(target));
        out.text(" = Some(");
        pending(out, tree, row);
        out.text(");");
        out.line();
    }
    out.text("break 'finish");
    out.text(decimal(target));
    out.text(" ");
    out.text(decimal(row.number));
    out.text("u32;");
}

function finalized(out: mut<Writer>, tree: Tree, row: Finalized): void {
    const label = decimal(row.label);
    out.text("let mut pending");
    out.text(label);
    out.text(": Option<tsonic_runtime::Failure> = None;");
    out.line();
    out.text("let route");
    out.text(label);
    out.text(" = 'finish");
    out.text(label);
    out.text(": {");
    out.depth += 1;
    out.line();
    sequence(out, tree, row.body);
    out.text("0u32");
    out.depth -= 1;
    out.line();
    out.text("};");
    out.line();
    block(out, tree, row.finalizer);
    out.line();
    if (row.routes.count === 0 && !row.completes) return;
    out.text("match route");
    out.text(label);
    out.text(" {");
    out.depth += 1;
    out.line();
    sequence(out, tree, row.routes);
    out.text(row.completes ? "_ => {}" : "_ => unreachable!()");
    out.depth -= 1;
    out.line();
    out.text("}");
}

function pair(out: mut<Writer>, tree: Tree, row: Pair): void {
    out.text("(");
    out.text(binding(tree, row.first));
    out.text(", ");
    out.text(binding(tree, row.second));
    out.text(") = ");
}

function readItem(out: mut<Writer>, tree: Tree, row: ReadItem, failed: Block | null): void {
    const manual = tree.bindings.at(row.target).manual;
    if (manual) out.text("unsafe { ");
    out.text(binding(tree, row.target));
    out.text(manual ? ".write(match " : " = match ");
    const stored = tree.bindings.at(row.source).manual;
    if (stored) out.text("unsafe { (*");
    out.text(binding(tree, row.source));
    if (stored) out.text(")");
    out.text(row.mode === "async" ? ".next().await" : ".next()");
    if (stored) out.text(" }");
    if (row.mode === "cursor") {
        out.text(" { Some(value) => value, None => ");
        block(out, tree, row.end);
        out.text(manual ? " }) };" : " };");
        return;
    }
    out.text(" { Ok(Some(value)) => value, Ok(None) => ");
    block(out, tree, row.end);
    out.text(", Err(error) => { ");
    if (failed !== null) sequence(out, tree, failed);
    if (failed === null || failed.count === 0 || !is<Pause>(tree.statement(failed, failed.count - 1))) {
        if (!row.fails) out.text("unreachable!(\"infallible sequence failed\");");
        else if (out.handler === "") out.text("return Err(error);");
        else {
            out.text("break 'catch");
            handlerName(out);
            out.text(" error;");
        }
    }
    out.text(manual ? "} }) };" : "} };");
}

function offer(out: mut<Writer>, tree: Tree, row: Offer, closed: Block | null): void {
    const value = row.value;
    if (out.cursor) {
        if (value !== null) {
            out.text("break 'produced Some(Some(");
            expression(out, tree, value);
            out.text("));");
        }
        return;
    }
    out.text("if let Err(error) = ");
    if (value === null) out.text("items.check()");
    else {
        out.text("items.give(");
        expression(out, tree, value);
        out.text(").await");
    }
    out.text(" { ");
    if (closed !== null) sequence(out, tree, closed);
    if (closed === null || closed.count === 0) out.text("return Err(error);");
    out.text(" }");
}

function onError(out: mut<Writer>, tree: Tree, row: OnError): void {
    out.text("if cleanup.is_err() {");
    out.depth += 1;
    out.line();
    sequence(out, tree, row.extra);
    out.text("let error = cleanup.unwrap_err();");
    out.line();
    const outer = out.handler;
    const handler = row.handler;
    if (handler !== null) out.handler = handler === 0 ? "" : decimal(handler - 1);
    pause(out, tree, new Pause(row.target, row.number, true, null, null));
    out.handler = outer;
    out.depth -= 1;
    out.line();
    out.text("}");
}

function collecting(out: mut<Writer>, tree: Tree, row: Collect | Attempt): void {
    if (is<Collect>(row)) {
        out.text("let mut cleanup: Result<(), tsonic_runtime::Failure> = ");
        out.text(row.closing ? "Err(error.clone())" : "Ok(())");
    } else if (is<Attempt>(row)) {
        out.text("tsonic_runtime::remember(&mut cleanup, ");
        if (!row.hook) out.text("tsonic_runtime::TryRelease::try_release(");
        expression(out, tree, row.value);
        out.text(row.hook ? ")" : "))");
    }
}

function initialize(out: mut<Writer>, tree: Tree, row: Storage | Destroy | Construction | Initialize): void {
    if (is<Storage>(row)) storage(out, tree, row);
    else if (is<Destroy>(row)) {
        destroy(out, tree, row);
    } else if (is<Construction>(row)) {
        construction(out, tree, row);
    } else if (is<Initialize>(row)) {
        out.text("unsafe { (&raw mut ");
        plain(out, tree, row.place, true);
        out.text(").write(");
        expression(out, tree, row.value);
        out.text(") }");
    }
}

// Closure bypasses every catch on the suspended path. The error is moved
// across each finalizer, and each later failed release replaces it.
function closeRoute(out: mut<Writer>, tree: Tree, row: CloseRoute): void {
    if (row.conditional) out.text("if error.closing ");
    out.text("{ let mut cleanup: Result<(), tsonic_runtime::Failure> = Err(");
    const source = row.source;
    if (source === null) out.text("error");
    else {
        out.text("pending");
        out.text(decimal(source));
        out.text(".take().expect(\"pending close\")");
    }
    out.text("); ");
    sequence(out, tree, row.actions);
    const target = row.target;
    if (target === null) out.text("return Err(cleanup.unwrap_err());");
    else {
        out.text("let error = cleanup.unwrap_err(); ");
        pause(out, tree, new Pause(target, row.number, true, null, null));
    }
    out.text(" }");
}

function handlerName(out: mut<Writer>): void {
    const name = out.handler;
    out.text(name);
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
    if (failed !== null) sequence(out, tree, failed);
    if (failed === null || failed.count === 0 || !is<Pause>(tree.statement(failed, failed.count - 1))) {
        if (out.handler === "") out.text("return Err(error);");
        else {
            out.text("break 'catch");
            handlerName(out);
            out.text(" error;");
        }
    }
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
