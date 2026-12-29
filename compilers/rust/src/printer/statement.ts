import { endCall, endTail } from "./step.js";
import { opening, jump, stepLabel, openConsumer, closeConsumer } from "./loop.js";
import { pinned } from "./frame.js";
import { Literal } from "../tree/literal.js";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { decimal } from "../platform/format.js";
import type { Block } from "../tree/block.js";
import {
    collecting,
    evaluate,
    unreadStore,
    testedPattern,
    setFlag,
    grow,
    store,
    decompose,
    initialize,
    install,
    hold,
} from "./parts.js";
import {
    forwardRound,
    walkRound,
    Depart,
    Visit,
    PinnedFrame,
    Grow,
    Group,
    CatchError,
    Installed,
    FilledObject,
    Offer,
    Request,
    Delivery,
    Endings,
    End,
    ErrorValue,
    Finish,
    Defer,
    Attempt,
    Cases,
    Decompose,
    Pair,
    Finalized,
    Pause,
    Resume,
    Storage,
    Destroy,
    Guarded,
    Handled,
    Initialize,
    Hold,
    Assign,
    Branch,
    Match,
    Choice,
    Declare,
    Evaluate,
    Jump,
    ReadNext,
    Repeat,
    Return,
    type Statement,
    Store,
} from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { parameter } from "./types.js";
import { expression, printExpression } from "./code.js";
import { binding, bindingAttributes, keyPattern } from "./names.js";
import type { Writer } from "./writer.js";
import { RuntimeOperation } from "../tree/expression.js";
function single(out: mut<Writer>, tree: Tree, row: Statement): void {
    let part = out.statement();
    statement(part, tree, row);
    out.appendStatement(part, is<Hold | ErrorValue | Declare | Finalized | ReadNext>(row));
}

export function block(out: mut<Writer>, tree: Tree, body: Block): void {
    out.text("{");
    out.depth += 1;
    for (let i: uint32 = 0; i < body.count; i += 1) {
        out.line();
        single(out, tree, tree.statement(body, i));
    }
    out.depth -= 1;
    out.line();
    out.text("}");
}

export function statement(out: mut<Writer>, tree: Tree, row: Statement): void {
    if (is<Match>(row)) {
        return match(out, tree, row);
    }
    if (is<Depart>(row)) {
        return depart(out, tree, row);
    }
    if (is<Visit>(row)) {
        return visit(out, tree, row);
    }
    if (is<PinnedFrame>(row)) {
        return pinned(out, tree, row);
    }
    if (is<Grow>(row)) {
        return grow(out, tree, row);
    }
    if (is<ReadNext>(row)) {
        return readNext(out, tree, row);
    }
    if (is<Group>(row)) {
        return sequence(out, tree, row.body);
    }
    if (is<CatchError>(row)) {
        return caught(out, row);
    }
    if (is<Offer | Request | Delivery>(row)) {
        return suspension(out, tree, row);
    }
    if (is<Endings>(row)) {
        return endings(out, tree, row);
    }
    if (is<End>(row)) {
        return end(out, tree, row);
    }
    if (is<Finish>(row)) {
        return finish(out, tree, row);
    }
    if (is<Finalized>(row)) {
        return finalized(out, tree, row);
    }
    if (is<Cases>(row)) {
        return cases(out, tree, row);
    }
    if (is<Pause>(row)) {
        return pause(out, row);
    }
    if (is<Handled>(row)) {
        return handled(out, tree, row);
    }
    if (is<Guarded>(row)) {
        return guarded(out, tree, row);
    }
    if (is<ErrorValue>(row)) {
        out.text("let ts0_error = ");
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
    } else if (is<Attempt>(row)) {
        collecting(out, tree, row);
    } else if (is<Installed | FilledObject>(row)) {
        install(out, tree, row);
    } else if (is<Decompose>(row)) {
        decompose(out, tree, row);
    } else if (is<Storage | Destroy | Initialize>(row)) {
        initialize(out, tree, row);
    } else if (is<Declare>(row)) {
        if (tree.declared(row.variable.name)) {
            return;
        }
        bindingAttributes(out, tree, row.variable.name);
        out.text("let ");
        parameter(out, tree, row.variable);
    } else if (is<Store>(row)) {
        store(out, tree, row);
    } else if (is<Pair>(row)) {
        pair(out, tree, row);
        expression(out, tree, row.value);
    } else if (is<Hold>(row)) {
        hold(out, tree, row);
    } else if (is<Assign>(row)) {
        if (tree.liveFlag(row.target)) {
            return setFlag(out, tree, row);
        }
        const manual = tree.bindings.at(row.target).manual;
        if (manual) {
            out.text("unsafe { ");
        }
        out.text(binding(tree, row.target));
        out.text(manual ? ".write(" : " = ");
        expression(out, tree, row.value);
        if (manual) {
            out.text(") }");
        }
    } else if (is<Evaluate>(row)) {
        evaluate(out, tree, row);
    } else if (is<Return>(row)) {
        returned(out, tree, row);
    } else if (is<Branch | Choice>(row)) {
        return branch(out, tree, row);
    } else if (is<Repeat>(row)) {
        return repeat(out, tree, row);
    } else if (is<Jump>(row)) {
        jump(out, row);
    }
    out.text(";");
}

export function sequence(out: mut<Writer>, tree: Tree, rows: Block): void {
    for (let i: uint32 = 0; i < rows.count; i += 1) {
        single(out, tree, tree.statement(rows, i));
        out.line();
    }
}

function guarded(out: mut<Writer>, tree: Tree, row: Guarded): void {
    const action = tree.statementAt(row.action);
    if (!is<Assign>(action) && !is<Pair>(action) && !is<Evaluate>(action)) {
        throw new Error("A failure edge requires a fallible action");
    }
    const manual = row.completes && is<Assign>(action) && tree.bindings.at(action.target).manual;
    if (row.completes && is<Pair>(action)) {
        pair(out, tree, action);
    }
    if (row.completes && is<Assign>(action)) {
        if (manual) {
            out.text("unsafe { ");
        }
        out.text(binding(tree, action.target));
        out.text(manual ? ".write(" : " = ");
    }
    const failed = row.failed;
    if (failed !== null) {
        out.text("match ");
    }
    printExpression(
        out,
        tree,
        is<Assign>(action) ? action.value : is<Pair>(action) ? action.value : action.value,
        false,
    );
    if (failed === null) {
        return out.text(manual ? "?) };" : "?;");
    }
    out.text(
        row.completes ? " { Ok(value) => value, Err(ts0_error) => " : " { Ok(_) => unreachable!(), Err(ts0_error) => ",
    );
    block(out, tree, failed);
    out.text(manual ? " }) };" : " };");
}

function readNext(out: mut<Writer>, tree: Tree, row: ReadNext): void {
    out.text("let Some(");
    if (row.item === "element") {
        const current = tree.element(row.target);
        if (current === null) {
            throw new Error("Missing iterator element");
        }
        out.text("(ts0_at, ");
        out.text(binding(tree, current));
        out.text(")");
    } else if (row.item === "entry") {
        out.text("(ts0_at, _, _)");
    } else if (row.item === "scalar") {
        out.text("ts0_ch");
    } else {
        throw new Error("Unknown iterator item");
    }
    out.text(") = ts0_iter");
    out.text(decimal(row.request));
    out.text(".next() else ");
    block(out, tree, row.exhausted);
    out.text(";");
    out.line();
    out.text(binding(tree, row.target));
    if (row.item === "element") {
        out.text(" = ts0_at as u32;");
    } else if (row.item === "entry") {
        out.text(" = ts0_at;");
    } else {
        out.text(" = ts0_ch;");
    }
}

function repeat(out: mut<Writer>, tree: Tree, row: Repeat): void {
    opening(out, tree, row);
    const test = row.head.test;
    if (test !== null) {
        if (row.head.prepare.count !== 0) {
            out.text("{");
            out.depth += 1;
            out.line();
            sequence(out, tree, row.head.prepare);
        }
        expression(out, tree, test);
        if (row.head.prepare.count !== 0) {
            out.depth -= 1;
            out.line();
            out.text("}");
        }
        out.text(" ");
    }
    if (!row.head.step && row.step.count === 0) {
        return block(out, tree, row.body);
    }
    out.text("{");
    out.depth += 1;
    out.line();
    if (row.head.step) {
        stepLabel(out, row);
    }
    block(out, tree, row.body);
    if (row.step.count !== 0) {
        out.line();
        block(out, tree, row.step);
    }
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
    const unused = unreadStore(out, tree, row.error, null);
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
    out.text(unused ? "}; }" : "};");
    out.line();
    sequence(out, tree, row.handler);
    out.depth -= 1;
    out.line();
    out.text("}");
}
function returned(out: mut<Writer>, tree: Tree, row: Return): void {
    const value = row.value;
    if (value !== null) {
        const action = tree.expressions.at(value);
        if (is<RuntimeOperation>(action) && action.key === "failure.damaged") {
            return expression(out, tree, value);
        }
    }
    out.text("return");
    if (row.failure) {
        out.text(" Err(");
    } else if (row.success) {
        out.text(" Ok(");
    }
    if (value === null && row.failure) {
        out.text("ts0_error");
    } else if (value !== null) {
        if (!row.success && !row.failure) {
            out.text(" ");
        }
        expression(out, tree, value);
    } else if (row.success) {
        out.text("()");
    }
    if (row.success || row.failure) {
        out.text(")");
    }
}

function finalized(out: mut<Writer>, tree: Tree, row: Finalized): void {
    const label = decimal(row.label);
    out.text("let (_ts0_route");
    out.text(label);
    out.text(", _ts0_pending");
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
    out.text("match _ts0_route");
    out.text(label);
    out.text(" {");
    out.depth += 1;
    for (let i: uint32 = 0; i < row.arms.count; i += 1) {
        const arm = tree.statement(row.arms, i);
        if (!is<Resume>(arm)) {
            throw new Error("Expected a waiting arm");
        }
        out.line();
        out.text(decimal(arm.number));
        out.text(" => { ");
        if (arm.error) {
            out.text("let ts0_error = _ts0_pending");
            out.text(label);
            out.text('.expect("waiting error"); ');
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
    if (row.closed) {
        out.text(row.failed ? "Closed(Err(ts0_error));" : "Closed(Ok(()));");
    } else if (row.failed) {
        out.text("Failed(ts0_error);");
    } else {
        out.text("Delivered(");
        const value = row.value;
        if (value === null) {
            out.text("()");
        } else {
            expression(out, tree, value);
        }
        out.text(");");
    }
}

function endings(out: mut<Writer>, tree: Tree, row: Endings): void {
    out.text("let mut ts0_last_end = None;");
    out.line();
    sequence(out, tree, row.body);
    out.text("if let Some(ts0_error) = ts0_last_end ");
    block(out, tree, row.failed);
}

function end(out: mut<Writer>, tree: Tree, row: End): void {
    const value = row.value;
    const failed = row.failed;
    if (failed !== null) {
        out.text("if let Err(ts0_error) = ");
    }
    if (value === null) {
        out.text("_closed");
    } else {
        out.text(endCall(true, row.executor));
        expression(out, tree, value);
        out.text(endTail(row.executor));
    }
    if (failed === null) {
        out.text('.expect("infallible end");');
    } else if (row.remember) {
        out.text(" { ");
        sequence(out, tree, failed);
        out.text("ts0_last_end = Some(ts0_error); }");
    } else {
        out.text(" ");
        block(out, tree, failed);
    }
}

function suspension(out: mut<Writer>, tree: Tree, row: Offer | Request | Delivery): void {
    if (is<Offer>(row)) {
        return offer(out, tree, row);
    }
    if (is<Request>(row)) {
        return request(out, tree, row);
    }
    delivery(out, tree, row);
}

function offer(out: mut<Writer>, tree: Tree, row: Offer): void {
    if (out.direct) {
        return give(out, tree, row);
    }
    const value = row.value;
    if (value === null) {
        out.text("match items.start()");
    } else {
        out.text("match items.give(");
        expression(out, tree, value);
        if (row.release === 2) {
            out.text(", tsonic_runtime::TryRelease::try_release)");
        } else if (row.release === 1) {
            out.text(", |item| { tsonic_runtime::Release::release(item); Ok(()) })");
        } else {
            out.text(", |_| Ok(()))");
        }
    }
    out.text(".await {");
    out.depth += 1;
    out.line();
    out.text("tsonic_runtime::task::Delivery::Delivered(()) => (),");
    out.line();
    out.text("tsonic_runtime::task::Delivery::Failed(_) => unreachable!(),");
    out.line();
    out.text("tsonic_runtime::task::Delivery::Closed(_closed) => ");
    failureExit(out, tree, row.closed);
    out.depth -= 1;
    out.line();
    out.text("};");
}

function request(out: mut<Writer>, tree: Tree, row: Request): void {
    if (row.mode !== 0 && out.direct) {
        return;
    }
    const name = binding(tree, row.source);
    const target = binding(tree, row.target);
    out.text("match ");
    out.text(name);
    out.text(".take().unwrap()");
    out.text(row.waits ? ".next().await {" : ".next() {");
    out.depth += 1;
    out.line();
    out.text("tsonic_runtime::sequence::Advance::Item(rest, ts0_item) => {");
    out.depth += 1;
    out.line();
    out.text(name);
    out.text(" = Some(rest);");
    out.line();
    const held = tree.bindings.at(row.target).manual;
    if (held) {
        out.text("unsafe { ");
    }
    out.text(target);
    out.text(held ? ".write(ts0_item) };" : " = ts0_item;");
    out.depth -= 1;
    out.line();
    out.text("},");
    out.line();
    out.text("tsonic_runtime::sequence::Advance::Exhausted => ");
    block(out, tree, row.exits.exhausted);
    out.text(",");
    out.line();
    out.text(
        row.exits.failed === null
            ? "tsonic_runtime::sequence::Advance::Failed(_) => "
            : "tsonic_runtime::sequence::Advance::Failed(ts0_error) => ",
    );
    failureExit(out, tree, row.exits.failed);
    out.text(",");
    out.line();
    out.text("tsonic_runtime::sequence::Advance::Closed(_closed) => ");
    failureExit(out, tree, row.exits.closed);
    out.depth -= 1;
    out.line();
    out.text("}");
}

function delivery(out: mut<Writer>, tree: Tree, row: Delivery): void {
    const target = row.target;
    const manual = target !== null && tree.bindings.at(target).manual;
    if (target !== null) {
        if (manual) {
            out.text("unsafe { ");
        }
        out.text(binding(tree, target));
        out.text(manual ? ".write(" : " = ");
    }
    out.text("match ");
    expression(out, tree, row.task);
    out.text(row.immediate ? " {" : ".wait().await {");
    out.depth += 1;
    out.line();
    out.text("tsonic_runtime::task::Delivery::Delivered(value) => value,");
    out.line();
    out.text(
        row.failed === null
            ? "tsonic_runtime::task::Delivery::Failed(_) => "
            : "tsonic_runtime::task::Delivery::Failed(ts0_error) => ",
    );
    failureExit(out, tree, row.failed);
    out.text(",");
    out.line();
    out.text("tsonic_runtime::task::Delivery::Closed(_closed) => ");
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

// Rust checks initialization on both edges of even a literal if.
// A literal has no effects and the verifier may have omitted the other arm.
function match(out: mut<Writer>, tree: Tree, row: Match): void {
    out.text("match ");
    expression(out, tree, row.value);
    out.text(" {");
    out.depth += 1;
    for (let i: uint32 = 0; i < row.arms.count; i += 1) {
        out.line();
        const arm = tree.arms.at(tree.arms.item(row.arms, i));
        keyPattern(out, tree, arm.key);
        out.text(" => ");
        block(out, tree, arm.body);
    }
    if (row.other !== null) {
        out.line();
        out.text("_ => ");
        block(out, tree, row.other);
    }
    out.depth -= 1;
    out.line();
    out.text("}");
}

function branch(out: mut<Writer>, tree: Tree, row: Branch | Choice): void {
    if (is<Choice>(row)) {
        out.text("'choice");
        out.text(decimal(row.label));
        out.text(": ");
        return block(out, tree, row.body);
    }
    const test = tree.expressions.at(row.test);
    if (is<Literal>(test) && test.type.name === "bool") {
        return block(out, tree, test.bits.word3 === 0 ? row.no : row.yes);
    }
    const inverse = row.yes.count === 0 && row.no.count !== 0;
    if (inverse || !testedPattern(out, tree, row.test)) {
        out.text(inverse ? "if !(" : "if ");
        expression(out, tree, row.test);
        out.text(inverse ? ") " : " ");
    }
    if (inverse) {
        return block(out, tree, row.no);
    }
    block(out, tree, row.yes);
    if (row.no.count === 0) {
        return;
    }
    out.text(" else ");
    block(out, tree, row.no);
}

function failureExit(out: mut<Writer>, tree: Tree, failed: Block | null): void {
    if (failed === null) {
        out.text("unreachable!()");
    } else {
        block(out, tree, failed);
    }
}

function pause(out: mut<Writer>, row: Pause): void {
    out.text("break 'finish");
    out.text(decimal(row.target));
    out.text(" (");
    out.text(decimal(row.number));
    out.text(row.failure ? "u32, Some(ts0_error));" : "u32, None);");
}

function caught(out: mut<Writer>, row: CatchError): void {
    out.text("break 'catch");
    out.text(decimal(row.target.position));
    out.text(" ts0_error;");
}

function give(out: mut<Writer>, tree: Tree, row: Offer): void {
    const value = row.value;
    if (value === null) {
        out.text("if !opened ");
    } else {
        out.text("if each(");
        expression(out, tree, value);
        out.text(").is_break() ");
    }
    out.text("{ let _closed = Ok::<(), tsonic_runtime::Failure>(()); ");
    failureExit(out, tree, row.closed);
    out.text(" }");
}

// The step and the round retain their labels. Exhaustion is outside the
// callback, so the checked end block can transfer to its enclosing loop.
function visit(out: mut<Writer>, tree: Tree, row: Visit): void {
    if (row.request.mode !== walkRound && !out.direct) {
        sequence(out, tree, row.locals);
        return repeat(out, tree, row.loop);
    }
    const forwarded = row.relay;
    if (forwarded !== null) {
        return relay(out, tree, row, forwarded);
    }
    const label = decimal(row.loop.label);
    const request = row.request;
    out.text(
        row.routes.count === 0
            ? "match tsonic_runtime::sequence::relay(&mut "
            : "match tsonic_runtime::sequence::walk(&mut ",
    );
    out.text(binding(tree, request.source));
    out.text(", &mut |ts0_item| {");
    out.depth += 1;
    out.line();
    sequence(out, tree, row.locals);
    const manual = tree.bindings.at(request.target).manual;
    if (manual) {
        out.text("unsafe { ");
    }
    out.text(binding(tree, request.target));
    out.text(manual ? ".write(ts0_item) };" : " = ts0_item;");
    out.line();
    const exit = tree.consumerExit(row);
    if (exit) {
        openConsumer(out, row.loop);
    }
    if (row.loop.head.step) {
        stepLabel(out, row.loop);
    }
    block(out, tree, row.loop.body);
    if (row.loop.head.step) {
        if (row.loop.step.count !== 0) {
            block(out, tree, row.loop.step);
        }
        out.line();
        out.text(exit ? "return core::ops::ControlFlow::Continue(());" : "core::ops::ControlFlow::Continue(())");
    }
    if (exit) {
        closeConsumer(out, row.routes.count === 0);
    }
    out.depth -= 1;
    out.line();
    out.text("}) {");
    out.depth += 1;
    out.line();
    out.text("Ok(core::ops::ControlFlow::Continue(())) => 'outer");
    out.text(label);
    out.text(": ");
    block(out, tree, request.exits.exhausted);
    out.text(",");
    out.line();
    if (row.routes.count === 0) {
        out.text("Ok(core::ops::ControlFlow::Break(())) => (),");
    } else {
        exits(out, tree, row);
    }
    out.line();
    out.text(request.exits.failed === null ? "Err(_) => " : "Err(ts0_error) => ");
    failureExit(out, tree, request.exits.failed);
    out.depth -= 1;
    out.line();
    out.text("}");
}

function exits(out: mut<Writer>, tree: Tree, row: Visit): void {
    if (tree.consumerExit(row)) {
        out.text("Ok(core::ops::ControlFlow::Break((0, None))) => (),");
    }
    for (let i: uint32 = 0; i < row.routes.count; i += 1) {
        const transfer = tree.transfers.at(tree.transfers.item(row.routes, i));
        out.line();
        out.text("Ok(core::ops::ControlFlow::Break((");
        out.text(decimal(transfer.number));
        out.text(transfer.error ? ", Some(ts0_error)))) => " : ", None))) => ");
        block(out, tree, transfer.body);
        out.text(",");
    }
    out.line();
    out.text("Ok(core::ops::ControlFlow::Break(_)) => unreachable!(),");
}

function relay(out: mut<Writer>, tree: Tree, row: Visit, offer: Offer): void {
    const request = row.request;
    out.text("match tsonic_runtime::sequence::relay(&mut ");
    out.text(binding(tree, request.source));
    out.text(", each) {");
    out.depth += 1;
    out.line();
    out.text("Ok(core::ops::ControlFlow::Continue(())) => 'outer");
    out.text(decimal(row.loop.label));
    out.text(": ");
    block(out, tree, request.exits.exhausted);
    out.text(",");
    out.line();
    out.text("Ok(core::ops::ControlFlow::Break(())) => { let _closed = Ok::<(), tsonic_runtime::Failure>(()); ");
    failureExit(out, tree, offer.closed);
    out.text(" },");
    out.line();
    out.text(request.exits.failed === null ? "Err(_) => " : "Err(ts0_error) => ");
    failureExit(out, tree, request.exits.failed);
    out.depth -= 1;
    out.line();
    out.text("}");
}

function depart(out: mut<Writer>, tree: Tree, row: Depart): void {
    if (row.mode === forwardRound || (row.mode !== walkRound && !out.direct)) {
        return block(out, tree, tree.transfers.row(row.number - 1).body);
    }
    out.text("return core::ops::ControlFlow::Break((");
    out.text(decimal(row.number));
    out.text(row.error ? "u32, Some(ts0_error)))" : "u32, None::<tsonic_runtime::Failure>))");
}
