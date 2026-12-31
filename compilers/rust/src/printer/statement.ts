import { chainBranch, singleGroup, alternative } from "./condition.js";
import { statementLine, statementNotes } from "./attributes.js";
import {
    CaughtValue,
    AwaitResult,
    UnitChain,
    PassEnd,
    ReportEnd,
    SaveEnd,
    NextItem,
    CloseResult,
} from "../tree/statement.js";
import { Fallible, IfValue, TailValue } from "../tree/expression.js";
import { Remember } from "../tree/statement.js";
import { enqueue } from "./release/work.js";
import { ArmPrinter } from "./access.js";
import { endCall, endTail } from "./release/header.js";
import { opening, jump, rangeHead, stepLabel } from "./loop.js";
import { Literal } from "../tree/literal.js";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import type { Block } from "../tree/block.js";
import {
    collecting,
    evaluate,
    tailUnit,
    presentPattern,
    payloadPattern,
    payloadPair,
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
    PushItem,
    JoinBlock,
    JoinExit,
    IndexGuard,
    Grow,
    ReserveList,
    Group,
    CatchError,
    Installed,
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
    HoldArm,
    Assign,
    Branch,
    Match,
    Choice,
    Declare,
    Evaluate,
    Jump,
    Repeat,
    Return,
    type Statement,
    Store,
} from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { parameter, heldResult } from "./types.js";
import { expression, printExpression } from "./code.js";
import { binding, payloadVariant, bindingAttributes, origin, keyPattern, unreadName } from "./names.js";
import type { BlockPrinter, Writer } from "./writer.js";
// The blocks that an expression contains.
export class Statements implements BlockPrinter {
    constructor() {}

    block(out: mut<Writer>, tree: Tree, body: Block): void {
        block(out, tree, body);
    }
    sequence(out: mut<Writer>, tree: Tree, rows: Block): void {
        sequence(out, tree, rows);
    }
}

export function block(out: mut<Writer>, tree: Tree, body: Block): void {
    contents(out, tree, body, false, false);
}

export function routineBlock(out: mut<Writer>, tree: Tree, body: Block, unit: boolean): void {
    contents(out, tree, body, unit, true);
}

function contents(out: mut<Writer>, tree: Tree, body: Block, unit: boolean, tail: boolean): void {
    const group = singleGroup(tree, body);
    if (group !== null) {
        return contents(out, tree, group, unit, tail);
    }
    out.text("{");
    out.depth += 1;
    for (let i: uint32 = 0; i < body.count; i += 1) {
        const row = tree.statement(body, i);
        if (unit && i + 1 === body.count && is<Return>(row) && row.value === null && !row.failure && !row.success) {
            break;
        }
        statementLine(out, tree, body, i);
        statementNotes(out, tree, body, i, false);
        if (is<Hold>(row) && i + 1 < body.count) {
            const loop = tree.statement(body, i + 1);
            if (
                is<Repeat>(loop) &&
                tree.notes.lookup(tree.statementPosition(body, i), 2) === null &&
                tree.notes.lookup(tree.statementPosition(body, i + 1), 1) === null &&
                rangeHead(out, tree, row, loop)
            ) {
                block(out, tree, loop.body);
                statementNotes(out, tree, body, i + 1, true);
                i += 1;
                continue;
            }
        }
        if (tail && i + 2 === body.count && tailUnit(out, tree, body, i)) {
            break;
        }
        if (tail && i + 1 === body.count && is<Return>(row)) {
            returned(out, tree, row, true);
        } else {
            statement(out, tree, row);
        }
        statementNotes(out, tree, body, i, true);
    }
    out.depth -= 1;
    out.line();
    out.text("}");
}

export function statement(out: mut<Writer>, tree: Tree, row: Statement): void {
    if (is<CaughtValue>(row)) {
        return caughtValue(out, tree, row);
    }
    if (is<AwaitResult>(row)) {
        return awaitResult(out, tree, row);
    }
    if (is<UnitChain>(row)) {
        return unitChain(out, tree, row);
    }
    if (is<ReportEnd>(row)) {
        const failed = row.failed;
        if (failed === null) {
            out.text(concat(binding(tree, row.result), "?;"));
        } else {
            out.text(concat("if let Err(ts0_error) = ", binding(tree, row.result)));
            out.text(" ");
            block(out, tree, failed);
        }
        return;
    }
    if (is<NextItem>(row)) {
        const held = tree.bindings.at(row.target).manual;
        out.text("let Some(");
        out.text(held ? "ts0_item" : binding(tree, row.target));
        out.text(") = ");
        const grouped = is<Fallible | IfValue | TailValue>(tree.expressionAt(row.advance));
        if (grouped) {
            out.text("(");
        }
        expression(out, tree, row.advance);
        out.text(grouped ? ") else " : " else ");
        block(out, tree, row.exhausted);
        out.text(";");
        if (held) {
            out.line();
            out.text("let mut ");
            out.text(binding(tree, row.target));
            out.text(" = Some(ts0_item);");
        }
        return;
    }
    if (is<CloseResult>(row)) {
        out.text("return ");
        out.path("tsonic_runtime::task::Delivery::Closed");
        out.text("(");
        const value = row.value;
        if (value === null) {
            out.text("_closed");
        } else {
            endCall(out, true, row.executor);
            expression(out, tree, value);
            endTail(out, row.executor);
        }
        out.text(");");
        return;
    }
    if (is<Match>(row)) {
        return match(out, tree, row);
    }
    if (is<JoinBlock>(row)) {
        const target = row.target;
        if (target !== null) {
            out.text("let ");
            out.text(binding(tree, target));
            out.text(" = ");
        }
        out.text("'join");
        out.text(decimal(row.label));
        out.text(": ");
        block(out, tree, row.body);
        out.text(";");
        return;
    }
    if (is<JoinExit>(row)) {
        out.text("break 'join");
        out.text(decimal(row.label));
        const value = row.value;
        if (value !== null) {
            out.text(" ");
            expression(out, tree, value);
        }
        out.text(";");
        return;
    }
    if (is<PushItem>(row)) {
        expression(out, tree, row.target);
        out.text(".push(");
        expression(out, tree, row.value);
        out.text(");");
        return;
    }
    if (is<IndexGuard>(row)) {
        out.text("if let Err(ts0_error) = ");
        out.path("tsonic_runtime::slice::check");
        out.text("(");
        out.text(decimal(row.index));
        out.text(", ");
        expression(out, tree, row.limit);
        out.text(") ");
        block(out, tree, row.failed);
        return;
    }
    continuation(out, tree, row);
}

function declare(out: mut<Writer>, tree: Tree, row: Declare): void {
    if (tree.inlined(row.variable.name) || tree.unusedPart(row.variable.name)) {
        return;
    }
    bindingAttributes(out, tree, row.variable.name);
    if (row.authored) {
        origin(out, tree, row.variable.name, true, false);
    }
    if (tree.mixed(row.variable.name)) {
        initialize(out, tree, new Storage(row.variable, false));
    } else {
        out.text("let ");
        parameter(out, tree, row.variable);
    }
    out.text(";");
}

function assign(out: mut<Writer>, tree: Tree, row: Assign): void {
    if (tree.liveFlag(row.target)) {
        return setFlag(out, tree, row);
    }
    const mixed = row.assembly && tree.mixed(row.target);
    if (mixed) {
        out.text("if ");
        out.text(binding(tree, row.target));
        out.text(".is_none() { ");
    }
    const manual = row.assembly ? mixed : tree.bindings.at(row.target).manual;
    if (row.authored) {
        origin(out, tree, row.target, false, true);
    }
    out.text(binding(tree, row.target));
    out.text(manual ? " = Some(" : " = ");
    expression(out, tree, row.value);
    if (manual) {
        out.text(")");
    }
    if (mixed) {
        out.text("; }");
    }
    out.text(";");
}

function continuation(out: mut<Writer>, tree: Tree, row: Statement): void {
    if (is<Grow>(row)) {
        return grow(out, tree, row);
    }
    if (is<ReserveList>(row)) {
        out.text("let mut ");
        out.text(binding(tree, row.target));
        out.text(" = Vec::with_capacity((");
        expression(out, tree, row.source);
        out.text(").len()");
        if (row.additional !== 0) {
            out.text(" + ");
            out.text(decimal(row.additional));
        }
        out.text(");");
        return;
    }
    if (is<Group>(row)) {
        if (row.scoped) {
            return block(out, tree, row.body);
        }
        return sequence(out, tree, row.body);
    }
    if (is<CatchError>(row)) {
        return caught(out, tree, row);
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
        return pause(out, tree, row);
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
        enqueue(out, tree, row.job, concat("self.", row.field));
    } else if (is<Attempt>(row)) {
        collecting(out, tree, row);
    } else if (is<Installed>(row)) {
        if (!row.part.whole && tree.unusedPart(row.part.local)) {
            if (tree.quiet(row.value)) {
                return;
            }
            evaluate(out, tree, new Evaluate(row.value));
        } else {
            install(out, tree, row);
        }
    } else if (is<Decompose>(row)) {
        decompose(out, tree, row);
    } else if (is<Storage | Destroy | Initialize>(row)) {
        initialize(out, tree, row);
    } else if (is<Declare>(row)) {
        return declare(out, tree, row);
    } else if (is<Store>(row)) {
        store(out, tree, row);
    } else if (is<Pair>(row)) {
        pair(out, tree, row);
        expression(out, tree, row.value);
    } else if (is<Hold>(row)) {
        hold(out, tree, row);
    } else if (is<HoldArm>(row)) {
        new ArmPrinter(expression).held(out, tree, tree.holds.at(row.match).parts);
    } else if (is<Assign>(row)) {
        return assign(out, tree, row);
    } else if (is<Evaluate>(row)) {
        evaluate(out, tree, row);
    } else if (is<Return>(row)) {
        returned(out, tree, row, false);
    } else if (is<Branch | Choice>(row)) {
        return branch(out, tree, row);
    } else if (is<Repeat>(row)) {
        return repeat(out, tree, row);
    } else if (is<Jump>(row)) {
        jump(out, tree, row);
    }
    out.text(";");
}

function series(out: mut<Writer>, tree: Tree, rows: Block): void {
    for (let i: uint32 = 0; i < rows.count; i += 1) {
        if (i !== 0) {
            statementLine(out, tree, rows, i);
        }
        statementNotes(out, tree, rows, i, false);
        statement(out, tree, tree.statement(rows, i));
        statementNotes(out, tree, rows, i, true);
    }
}

export function sequence(out: mut<Writer>, tree: Tree, rows: Block): void {
    if (rows.count !== 0) {
        series(out, tree, rows);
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
        out.text(binding(tree, action.target));
        out.text(manual ? " = Some(" : " = ");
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
        return out.text(manual ? "?);" : "?;");
    }
    out.text(
        row.completes ? " { Ok(value) => value, Err(ts0_error) => " : " { Ok(_) => unreachable!(), Err(ts0_error) => ",
    );
    block(out, tree, failed);
    out.text(manual ? " });" : " };");
}

function repeat(out: mut<Writer>, tree: Tree, row: Repeat): void {
    opening(out, tree, row);
    const scan = row.traversal;
    if (scan !== null && (scan.cursor !== null || scan.index !== null)) {
        series(out, tree, row.body);
        out.depth -= 1;
        out.line();
        out.text("}");
        return;
    }
    const guarded = row.head.test === null && row.head.prepare.count !== 0;
    if (!guarded && !row.head.step && row.step.count === 0) {
        return block(out, tree, row.body);
    }
    out.text("{");
    out.depth += 1;
    out.line();
    if (guarded) {
        series(out, tree, row.head.prepare);
        out.line();
    }
    if (row.head.step) {
        stepLabel(out, tree, row);
    }
    if (row.head.step || row.head.scopeBeforeStep) {
        block(out, tree, row.body);
    } else {
        series(out, tree, singleGroup(tree, row.body) ?? row.body);
    }
    if (row.step.count !== 0) {
        if (row.head.step || row.body.count !== 0) {
            out.line();
        }
        series(out, tree, row.step);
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
    const local = tree.localName(row.error);
    if (local !== null && local.authored) {
        bindingAttributes(out, tree, row.error);
        out.text(tree.mutable(row.error) ? "let mut " : "let ");
        origin(out, tree, row.error, true, false);
        out.text(binding(tree, row.error));
        out.text(" = ");
    }
    out.text("'catch");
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
function unitChain(out: mut<Writer>, tree: Tree, row: UnitChain): void {
    const name = binding(tree, row.result);
    out.text(concat("let ", concat(name, " = ")));
    printExpression(out, tree, tree.expressions.item(row.calls, 0), false);
    out.depth += 1;
    for (let i: uint32 = 1; i < row.calls.count; i += 1) {
        out.line();
        out.text(".and_then(|()| ");
        printExpression(out, tree, tree.expressions.item(row.calls, i), false);
        out.text(")");
    }
    out.depth -= 1;
    out.text(";");
    out.line();
    endCall(out, true, row.executor);
    expression(out, tree, row.owner);
    endTail(out, row.executor);
    out.text("?;");
    out.line();
    out.text(name);
}

function returned(out: mut<Writer>, tree: Tree, row: Return, tail: boolean): void {
    const value = row.value;
    if (!tail) {
        out.text(value === null && !row.success && !row.failure ? "return" : "return ");
    }
    if (row.direct && value !== null) {
        printExpression(out, tree, value, false);
        return;
    }
    if (row.failure) {
        out.text("Err(");
    } else if (row.success) {
        out.text("Ok(");
    }
    if (value === null && row.failure) {
        out.text("ts0_error");
    } else if (value !== null) {
        expression(out, tree, value);
    } else if (row.success) {
        out.text("()");
    }
    if (row.success || row.failure) {
        out.text(")");
    }
}

function payloadType(out: mut<Writer>, label: string, count: uint32): void {
    out.text(concat("enum Ts0Payload", label));
    out.text("<");
    for (let i: uint32 = 0; i < count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        out.text(concat("T", decimal(i)));
    }
    out.text("> { ");
    for (let i: uint32 = 0; i < count; i += 1) {
        const index = decimal(i);
        out.text(concat("P", index));
        out.text(concat("(T", index));
        out.text("), ");
    }
    out.text("}");
    out.line();
}

function finalized(out: mut<Writer>, tree: Tree, row: Finalized): void {
    const label = decimal(row.label);
    if (row.payloads > 1) {
        payloadType(out, label, row.payloads);
    }
    out.text("let _ts0_pending");
    out.text(label);
    const previous = out.forwarding;
    if (row.forward) {
        out.forwarding = row.label;
        out.text(": Result<(), ");
        out.path("tsonic_runtime::Failure");
        out.text("> = 'finish");
    } else {
        out.text(": (u32, Result<Option<");
        out.text(row.payloads === 0 ? "()" : "_");
        out.text(">, ");
        out.path("tsonic_runtime::Failure");
        out.text(">) = 'finish");
    }
    out.text(label);
    out.text(": ");
    block(out, tree, row.body);
    out.forwarding = previous;
    out.text(";");
    for (let i: uint32 = 0; i < row.finalizer.count; i += 1) {
        out.line();
        statement(out, tree, tree.statement(row.finalizer, i));
    }
    if (row.forward) {
        out.line();
        out.text(concat("_ts0_pending", concat(label, "?;")));
    }
}

function cases(out: mut<Writer>, tree: Tree, row: Cases): void {
    out.text("match _ts0_pending");
    out.text(decimal(row.label));
    out.text(" {");
    out.depth += 1;
    for (let i: uint32 = 0; i < row.arms.count; i += 1) {
        const arm = tree.statement(row.arms, i);
        if (!is<Resume>(arm)) {
            throw new Error("Expected a waiting arm");
        }
        out.line();
        out.text("(");
        out.text(decimal(arm.number));
        const payload = arm.payload;
        if (arm.error) {
            out.text(", Err(ts0_error)");
        } else if (payload === null) {
            out.text(", Ok(None)");
        } else {
            out.text(", Ok(Some(");
            const variant = payloadVariant(tree, row.label, payload);
            if (variant !== null) {
                out.text(concat(variant, "("));
            }
            out.text(binding(tree, payload));
            out.text(variant === null ? "))" : ")))");
        }
        out.text(") => ");
        block(out, tree, arm.body);
    }
    out.line();
    out.text("_ => unreachable!(),");
    out.depth -= 1;
    out.line();
    out.text("}");
}

function finish(out: mut<Writer>, tree: Tree, row: Finish): void {
    const prefix = out.inPrefix;
    const ready = out.inReady;
    if (prefix) {
        out.text("break 'prefix ");
        out.path("core::ops::ControlFlow::Break");
        out.text("(");
    } else {
        out.text(ready ? "break 'ready " : "return ");
    }
    out.path("tsonic_runtime::task::Delivery");
    out.text("::");
    if (row.closed) {
        out.text(row.failed ? "Closed(Err(ts0_error))" : "Closed(Ok(()))");
    } else if (row.failed) {
        out.text("Failed(ts0_error)");
    } else {
        out.text("Delivered(");
        const value = row.value;
        if (value === null) {
            out.text("()");
        } else {
            expression(out, tree, value);
        }
        out.text(")");
    }
    out.text(prefix ? ");" : ";");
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
    if (is<SaveEnd>(failed)) {
        out.text(concat("let ", concat(binding(tree, failed.result), " = ")));
    } else if (failed !== null && !is<PassEnd>(failed)) {
        out.text("if let Err(ts0_error) = ");
    }
    if (value === null) {
        out.text("_closed");
    } else if (row.range) {
        printExpression(out, tree, value, false);
        if (failed === null) {
            return out.text(";");
        }
    } else {
        endCall(out, true, row.executor);
        expression(out, tree, value);
        endTail(out, row.executor);
    }
    if (failed === null) {
        out.text('.expect("infallible end");');
    } else if (is<PassEnd>(failed)) {
        out.text("?;");
    } else if (is<SaveEnd>(failed)) {
        out.text(";");
    } else if (is<Remember>(failed)) {
        out.text(" { ts0_last_end = Some(ts0_error); }");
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
    const value = row.value;
    if (value === null) {
        out.text("match ts0_items.start()");
    } else {
        out.text("match ts0_items.give(");
        expression(out, tree, value);
        heldResult(out, row.release);
    }
    out.text(value === null ? ".await {" : " {");
    out.depth += 1;
    out.line();
    out.path("tsonic_runtime::task::Delivery::Delivered");
    out.text("(()) => (),");
    out.line();
    out.path("tsonic_runtime::task::Delivery::Failed");
    out.text("(_) => unreachable!(),");
    out.line();
    out.path("tsonic_runtime::task::Delivery::Closed");
    out.text("(_closed) => ");
    failureExit(out, tree, row.closed);
    out.depth -= 1;
    out.line();
    out.text("};");
}

function request(out: mut<Writer>, tree: Tree, row: Request): void {
    const name = binding(tree, row.source);
    const target = binding(tree, row.target);
    const held = tree.bindings.at(row.target).manual;
    bindingAttributes(out, tree, row.target);
    origin(out, tree, row.target, true, false);
    out.text(held ? "let mut " : "let ");
    out.text(target);
    out.text(" = match ");
    out.text(name);
    out.text(".take().unwrap()");
    out.text(row.waits ? ".next().await {" : ".next() {");
    out.depth += 1;
    out.line();
    out.path("tsonic_runtime::sequence::Advance::Item");
    out.text("(rest, ts0_item) => {");
    out.depth += 1;
    out.line();
    out.text(name);
    out.text(" = Some(rest);");
    out.line();
    out.text(held ? "Some(ts0_item)" : "ts0_item");
    out.depth -= 1;
    out.line();
    out.text("},");
    out.line();
    out.path("tsonic_runtime::sequence::Advance::Exhausted");
    out.text(" => ");
    block(out, tree, row.exits.exhausted);
    out.text(",");
    out.line();
    out.path("tsonic_runtime::sequence::Advance::Failed");
    out.text(row.exits.failed === null ? "(_) => " : "(ts0_error) => ");
    failureExit(out, tree, row.exits.failed);
    out.text(",");
    out.line();
    out.path("tsonic_runtime::sequence::Advance::Closed");
    out.text("(_closed) => ");
    failureExit(out, tree, row.exits.closed);
    out.depth -= 1;
    out.line();
    out.text("};");
}

function delivery(out: mut<Writer>, tree: Tree, row: Delivery): void {
    const target = row.target;
    const manual = target !== null && tree.bindings.at(target).manual;
    if (target !== null) {
        out.text("let ");
        out.text(binding(tree, target));
        out.text(manual ? " = Some(" : " = ");
    }
    out.path("tsonic_runtime::receive");
    out.text("!(");
    expression(out, tree, row.task);
    if (!row.direct) {
        out.text(".wait()");
    }
    out.text(row.failed === null ? ", _error => " : ", ts0_error => ");
    failureExit(out, tree, row.failed);
    out.text(", _closed => ");
    failureExit(out, tree, row.closed);
    out.text(manual ? "));" : ");");
}

function pair(out: mut<Writer>, tree: Tree, row: Pair): void {
    if (unreadName(tree, row.first) || unreadName(tree, row.second)) {
        out.text("#[allow(unused_variables)]");
        out.line();
    }
    origin(out, tree, row.first, true, false);
    origin(out, tree, row.second, true, false);
    out.text("let (");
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
        for (let j: uint32 = 0; j < arm.keys.count; j += 1) {
            if (j !== 0) {
                out.text(" | ");
            }
            keyPattern(out, tree, tree.expressions.item(arm.keys, j));
        }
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
    const test = tree.expressionAt(row.test);
    if (is<Literal>(test) && test.type.name === "bool") {
        return block(out, tree, test.bits.word3 === 0 ? row.no : row.yes);
    }
    if (chainBranch(out, tree, row, printExpression)) {
        return;
    }
    const payload = tree.checkedPayload(row.test);
    if (payload !== null) {
        const second = tree.otherPayload(row.test);
        if (second !== null) {
            return payloadPair(out, tree, row, payload, second);
        }
        const chosen = payload.taken ? row.yes : row.no;
        const other = payload.taken ? row.no : row.yes;
        const guard = row.guard && chosen.count === 0;
        payloadPattern(out, tree, payload, guard);
        if (guard) {
            out.text(" else ");
            block(out, tree, other);
            out.text(";");
            return;
        }
        out.text(" ");
        block(out, tree, chosen);
        return otherwise(out, tree, other);
    }
    const inverse = row.yes.count === 0 && row.no.count !== 0;
    const present = row.present;
    if (!inverse && present !== null) {
        presentPattern(out, tree, present);
    } else if (inverse || !testedPattern(out, tree, row.test)) {
        out.text(inverse ? "if !(" : "if ");
        expression(out, tree, row.test);
        out.text(inverse ? ") " : " ");
    }
    if (inverse) {
        return block(out, tree, row.no);
    }
    block(out, tree, row.yes);
    otherwise(out, tree, row.no);
}

function otherwise(out: mut<Writer>, tree: Tree, body: Block): void {
    if (body.count === 0) {
        return;
    }
    out.text(" else ");
    const next = alternative(tree, body);
    if (next === null) {
        return block(out, tree, body);
    }
    branch(out, tree, next);
}

function failureExit(out: mut<Writer>, tree: Tree, failed: Block | null): void {
    if (failed === null) {
        out.text("unreachable!()");
    } else {
        block(out, tree, failed);
    }
}

function pause(out: mut<Writer>, tree: Tree, row: Pause): void {
    out.text("break 'finish");
    out.text(decimal(row.target));
    const forwarding = out.forwarding;
    if (forwarding !== null && forwarding === row.target) {
        out.text(row.failure ? " Err(ts0_error);" : " Ok(());");
        return;
    }
    out.text(" (");
    out.text(decimal(row.number));
    const payload = row.payload;
    if (row.failure) {
        out.text("u32, Err(ts0_error));");
    } else if (payload === null) {
        out.text("u32, Ok(None));");
    } else {
        out.text("u32, Ok(Some(");
        const variant = payloadVariant(tree, row.target, payload);
        if (variant !== null) {
            out.text(concat(variant, "("));
        }
        out.text(binding(tree, payload));
        out.text(variant === null ? ")));" : "))));");
    }
}

function caught(out: mut<Writer>, tree: Tree, row: CatchError): void {
    origin(out, tree, row.target, false, true);
    out.text("break 'catch");
    out.text(decimal(row.target.position));
    out.text(" ts0_error;");
}

function caughtValue(out: mut<Writer>, tree: Tree, row: CaughtValue): void {
    out.text(concat("let ", concat(binding(tree, row.result), " = match ")));
    printExpression(out, tree, row.call, false);
    out.text(" {");
    out.depth += 1;
    out.line();
    out.text("Ok(value) => value,");
    out.line();
    const error = row.error;
    if (error !== null) {
        origin(out, tree, error, true, false);
    }
    out.text("Err(");
    out.text(error === null ? "_" : binding(tree, error));
    out.text(") => ");
    expression(out, tree, row.fallback);
    out.text(",");
    out.depth -= 1;
    out.line();
    out.text("};");
}

function awaitResult(out: mut<Writer>, tree: Tree, row: AwaitResult): void {
    out.text("use tsonic_runtime::task::Delivery as Ts0Delivery;");
    out.line();
    out.text("let ts0_result = match ");
    expression(out, tree, row.child);
    out.text(".await {");
    out.depth += 1;
    out.line();
    out.text("Ts0Delivery::Delivered(");
    out.text(binding(tree, row.name));
    out.text(") => Ts0Delivery::Delivered(");
    expression(out, tree, row.output);
    out.text("),");
    out.line();
    out.text("Ts0Delivery::Failed(error) => Ts0Delivery::Failed(error),");
    out.line();
    out.text("Ts0Delivery::Closed(end) => Ts0Delivery::Closed(end),");
    out.depth -= 1;
    out.line();
    out.text("};");
    out.line();
    out.text("return match (ts0_result, ");
    endCall(out, true, row.executor);
    expression(out, tree, row.owner);
    endTail(out, row.executor);
    out.text(") {");
    out.depth += 1;
    out.line();
    out.text("(result, Ok(())) => result,");
    out.line();
    out.text("(Ts0Delivery::Closed(_), Err(error)) => Ts0Delivery::Closed(Err(error)),");
    out.line();
    out.text("(_, Err(error)) => Ts0Delivery::Failed(error),");
    out.depth -= 1;
    out.line();
    out.text("};");
}
