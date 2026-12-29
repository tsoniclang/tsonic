import { type mut } from "@platform/core";
import type { DriverAction, DriverCall, DriverCalls, FrameCall, InstallCall } from "../tree/driver.js";
import type { Tree } from "../tree/tree.js";
import { printType } from "./types.js";
import type { Writer } from "./writer.js";

function finish(out: mut<Writer>, call: DriverCall): void {
    if (call.caller) {
        out.text(", executor");
    }
    out.text(call.fails ? ")?" : ")");
}

function invoke(out: mut<Writer>, action: DriverAction): void {
    const form = action.form;
    if (!form.typed) {
        out.text("unsafe { (action.call())(action.environment()");
        if (action.caller) {
            out.text(", &owner");
        }
        out.text(") }");
    } else {
        out.text(form.pointer ? "action(" : "action.call(");
        if (action.caller) {
            out.text("&owner");
        }
        out.text(")");
    }
}

function release(out: mut<Writer>, action: DriverAction): void {
    if (action.form.pointer) {
        out.text("Ok::<(), Failure>(())");
    } else if (action.form.executor === null) {
        out.text("tsonic_runtime::TryRelease::try_release(action)");
    } else {
        out.text("tsonic_runtime::TryReleaseWith::try_release_with(action, &owner)");
    }
}

// Only cancellation calls the ordinary stop. A completed registration
// also has an action to end. Its end failure takes precedence.
function cancellation(out: mut<Writer>, stop: DriverAction): void {
    out.text("fn cancellation(action: ");
    out.text(stop.path);
    const caller = stop.caller || stop.form.executor !== null;
    out.text(caller ? ", executor: &Executor) -> Stop { let owner = executor.clone(); " : ", _: &Executor) -> Stop { ");
    out.text("Box::new(move |live| { let result = if live { ");
    invoke(out, stop);
    if (stop.form.plain) {
        out.text("; Ok(())");
    }
    out.text(" } else { Ok(()) }; ");
    release(out, stop);
    out.text("?; result }) }");
    out.line();
}

function retention(out: mut<Writer>, independent: boolean): void {
    out.text(independent ? "pub fn independent" : "pub(crate) fn retain");
    out.text("<T: 'static>(task: Task<T>, executor: &Executor) -> Result<Task<T>, Failure> { ");
    out.text(independent ? "task.retain(true, " : "task.retain(false, ");
    out.text("|poll, end, independent| { let rights = admit(poll, end, independent, executor)?; ");
    out.text("Ok(rights.map_stop(|action| cancellation(action, executor))) }) }");
    out.line();
}

function frameCall(out: mut<Writer>, row: FrameCall, retain: boolean, independent: boolean, background: boolean): void {
    out.text("type Action = ");
    out.text(row.stop.action.path);
    out.text(";");
    out.line();
    out.text("fn admit(poll: PollRoot, end: EndRoot, independent: bool, executor: &Executor)");
    out.text(" -> Result<Rights<Action>, Failure> { let rights = ");
    out.text(row.call.path);
    out.text("(");
    callback(out, row.poll, "poll", "PollRoot", false);
    out.text(", ");
    callback(out, row.end, "end", "EndRoot", false);
    out.text(", independent");
    finish(out, row.call);
    out.text("; Ok(Rights::new(rights.");
    out.text(row.stop.field);
    out.text(", rights.");
    out.text(row.wake.field);
    out.text(", |action| { ");
    invoke(out, row.wake.action);
    if (!row.wake.action.form.plain) {
        out.text('.expect("posting a wake failed")');
    }
    out.text("; }, |action| ");
    release(out, row.wake.action);
    out.text(")) }");
    out.line();
    if (retain) {
        retention(out, false);
    }
    if (independent) {
        retention(out, true);
    }
    if (background) {
        out.text(
            "pub(crate) fn background<T: 'static>(task: Task<T>, executor: &Executor) -> Result<Action, Failure> { ",
        );
        out.text("task.detach(|poll, end, independent| admit(poll, end, independent, executor)) }");
        out.line();
    }
}

// The task has already closed the child on refusal. Report only the final failure.
function reportCall(out: mut<Writer>, report: DriverCall): void {
    out.text("pub(crate) fn detach<T: 'static>(task: Task<T>, executor: &Executor) { ");
    out.text("let result = background(task, executor).and_then(|action| cancellation(action, executor)(false)); ");
    out.text("if let Err(error) = result { ");
    out.text(report.path);
    out.text(report.caller ? "(error, true, executor)" : "(error, true)");
    if (report.fails) {
        out.text('.expect("failure reporting failed")');
    }
    out.text("; } }");
    out.line();
}

function installCall(out: mut<Writer>, tree: Tree, row: InstallCall): void {
    out.text("pub(crate) fn suspend(register: ");
    printType(out, tree, row.register);
    out.text(", detach: ");
    printType(out, tree, row.detach);
    out.text(", question: ");
    printType(out, tree, row.question);
    out.text(", executor: &Executor) -> Result<Task<()>, Failure> { ");
    out.text("tsonic_runtime::task::subscription(move |deliver| { let action = ");
    out.text(row.call.path);
    out.text("(register, detach, question, ");
    callback(out, row.deliver, "deliver", "Deliver", true);
    finish(out, row.call);
    out.text("; Ok(cancellation(action, executor)) }) }");
    out.line();
}

export function driverModule(out: mut<Writer>, tree: Tree, calls: DriverCalls): void {
    const independent = tree.usage.invokes("crate::tsonic_driver::independent");
    const retain = tree.usage.invokes("crate::tsonic_driver::retain");
    const background = calls.report !== null || tree.usage.invokes("crate::tsonic_driver::background");
    if (independent) {
        out.text("pub ");
    }
    out.text("mod tsonic_driver { use tsonic_runtime::{task::*, Failure}; type Executor = ");
    out.text(calls.executor);
    out.text(";");
    out.line();
    if (independent || retain || calls.install !== null || calls.report !== null) {
        cancellation(out, calls.stop);
    }
    const frame = calls.frame;
    if (frame !== null && (independent || retain || background)) {
        frameCall(out, frame, retain, independent, background);
    }
    const report = calls.report;
    if (report !== null) {
        reportCall(out, report);
    }
    const install = calls.install;
    if (install !== null) {
        installCall(out, tree, install);
    }
    out.text("}");
    out.line();
}

// Pair the erased entry and its destructor with the same closed box.
// The borrowed callback cannot move the box or extend an argument's lifetime.
function callback(out: mut<Writer>, action: DriverAction, name: string, type: string, delivers: boolean): void {
    const typed = action.form.typed;
    if (!typed) {
        out.text("unsafe { ");
    }
    out.text(action.path);
    if (typed) {
        out.text("::new(move |");
    } else {
        out.text("::owned(");
        out.text(name);
        out.text(", &tsonic_runtime::function::Code { call: |at");
    }
    if (delivers) {
        out.text(typed ? "error" : ", error");
    }
    if (action.caller) {
        out.text(typed && !delivers ? "_" : ", _");
    }
    out.text("| ");
    if (typed) {
        out.text(name);
    } else {
        out.text("(&*at.cast::<");
        out.text(type);
        out.text(">())");
    }
    out.text(delivers ? ".call(error)" : ".call()");
    if (action.form.plain) {
        out.text('.expect("infallible driver action")');
    }
    if (typed) {
        return out.text(")");
    }
    out.text(", release: tsonic_runtime::function::free");
    const owner = action.form.executor;
    out.text(owner === null ? "::<" : "_with::<");
    out.text(type);
    if (owner !== null) {
        out.text(", ");
        out.text(owner);
    }
    out.text("> }) }");
}
