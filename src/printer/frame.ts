import { Error, is, type mut, type uint32 } from "@platform/core";
import { decimal } from "../platform/format.js";
import { Invoke } from "../tree/expression.js";
import { type PinnedFrame, directSequence, immediateTask, pinAsyncSequence, pinSequence, runningLocal, runningIndependent } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { expression } from "./code.js";
import { taskResult } from "./types.js";
import { binding } from "./names.js";
import type { Driver, DriverCall } from "../tree/item.js";
import { damaged } from "./runtime.js";
import type { Writer } from "./writer.js";

export function pinned(out: mut<Writer>, tree: Tree, row: PinnedFrame): void {
    const future = row.future;
    const index = decimal(row.target.position);
    const mode = row.mode === runningLocal ? (out.direct ? directSequence : pinSequence) :
        row.mode === runningIndependent && out.direct ? directSequence : row.mode;
    const yields = mode === pinSequence || mode === pinAsyncSequence;
    if (future === null) {
        if (mode === directSequence || mode === runningIndependent) return;
        if (yields) {
            out.text("let ready");
            out.text(index);
            out.text(" = core::cell::Cell::new(None);");
            out.line();
        }
        out.text("let mut pin");
        out.text(index);
        out.text(" = core::pin::pin!(None);");
        return;
    }
    const manual = tree.bindings.at(row.target).manual;
    if (manual) out.text("unsafe { ");
    out.text(binding(tree, row.target));
    out.text(manual ? ".write(" : " = ");
    if (mode === directSequence) {
        walkerInputs(out, tree, row);
    } else if (mode === immediateTask || mode === runningIndependent) {
        expression(out, tree, future);
        if (mode === immediateTask) out.text(".await");
    } else if (yields) {
        const call = tree.expressions.at(future);
        if (!is<Invoke>(call)) throw new Error("Missing local producer call");
        if (call.contract) {
            out.text("unsafe { tsonic_runtime::sequence::local::<_, _, ");
        } else out.text("tsonic_runtime::sequence::local::<_, _, ");
        out.text(mode === pinAsyncSequence ? "true" : "false");
        out.text(">(&mut pin");
        out.text(index);
        out.text(", &ready");
        out.text(index);
        out.text(", |items| crate::");
        out.text(call.item.module);
        out.text("::produce_");
        out.text(call.item.worker);
        out.text("(items");
        for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
            out.text(", ");
            expression(out, tree, tree.expressions.item(call.inputs, i));
        }
        out.text(call.contract ? ")) }" : "))");
    } else {
        out.text("tsonic_runtime::task::local(&mut pin");
        out.text(index);
        out.text(", ");
        expression(out, tree, future);
        taskResult(out, row.release, null);
    }
    if (manual) out.text(") }");
    out.text(";");
}

function walkerInputs(out: mut<Writer>, tree: Tree, row: PinnedFrame): void {
    const future = row.future;
    if (future === null) throw new Error("Expected a direct synchronous maker");
    const call = tree.expressions.at(future);
    if (!is<Invoke>(call)) throw new Error("Missing synchronous producer inputs");
    out.text("tsonic_runtime::sequence::Direct::Live(crate::");
    out.text(call.item.module);
    out.text("::Walk_");
    out.text(call.item.worker);
    out.text("(");
    for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
        if (i !== 0) out.text(", ");
        expression(out, tree, tree.expressions.item(call.inputs, i));
    }
    out.text("))");
}

function driverResult(out: mut<Writer>, entry: DriverCall, argumentsText: string): void {
    if (!entry.fails) out.text("Ok(");
    out.text(entry.path);
    out.text(argumentsText);
    if (!entry.fails) out.text(")");
}

function wakeRight(out: mut<Writer>, row: Driver): void {
    out.text("    struct Right { port: ");
    out.text(row.port);
    out.text(", ticket: u64 }\n");
    out.text("    impl Wake for Right {\n");
    out.text("        fn wake(self: Arc<Self>) { self.wake_by_ref(); }\n");
    out.text("        fn wake_by_ref(self: &Arc<Self>) {\n            ");
    if (row.entries.post.fails) out.text("if let Err(error) = ");
    out.text(row.entries.post.path);
    out.text("(&self.port, self.ticket)");
    if (row.entries.post.fails) {
        out.text(" ");
        damaged(out, "format_args!(\"Could not deliver an executor wake: {:?}\", error)");
    } else out.text(";");
    out.text("\n        }\n    }\n");
}

// Both callbacks share one owner-local cell. The wake right does not.
function enter(out: mut<Writer>, row: Driver): void {
    out.text("    pub(super) fn enter<T: 'static, F: Future<Output = Delivery<T>> + 'static>(\n");
    out.text("        future: F, release: fn(T) -> Result<(), Failure>,\n");
    out.text("        consume: impl FnOnce(T) -> Result<(), Failure> + 'static, main: bool, independent: bool,\n");
    out.text("    ) -> Result<u64, Failure> {\n        let port = ");
    out.text(row.entries.port.path);
    out.text(row.entries.port.fails ? "()?;\n" : "();\n");
    out.text("        let frame = Rc::new(Cell::new(Some((Box::pin(future), consume))));\n");
    out.text("        let active = frame.clone();\n");
    out.text("        let right = Rc::new(OnceCell::<Waker>::new());\n");
    out.text("        let poll = right.clone();\n        let resume = ");
    out.text(row.resume);
    out.text("::new(move || {\n");
    out.text("            let (mut future, consume) = active.take().expect(\"resumed inactive frame\");\n");
    out.text("            let mut cx = Context::from_waker(poll.get().expect(\"poll before registration\"));\n");
    out.text("            match Pin::as_mut(&mut future).poll(&mut cx) {\n");
    out.text("                Poll::Pending => { active.set(Some((future, consume))); Ok(false) }\n");
    out.text("                Poll::Ready(Delivery::Delivered(value)) => consume(value).map(|()| true),\n");
    out.text("                Poll::Ready(Delivery::Failed(error)) => Err(error),\n");
    out.text("                Poll::Ready(Delivery::Closed(result)) => result.map(|()| true),\n");
    out.text("            }\n        });\n        let end = ");
    out.text(row.end);
    out.text("::new(move || match frame.take() {\n");
    out.text("            Some((mut future, _)) => close_frame(Pin::as_mut(&mut future), release),\n");
    out.text("            None => Ok(()),\n        });\n        let ticket = ");
    out.text(row.entries.enter.path);
    out.text("(resume, end, main, independent)");
    out.text(row.entries.enter.fails ? "?;\n" : ";\n");
    out.text("        right.set(Waker::from(Arc::new(Right { port, ticket }))).expect(\"duplicate ticket\");\n");
    out.text("        Ok(ticket)\n    }\n");
}

export function printDriver(out: mut<Writer>, row: Driver): void {
    out.text("#[forbid(unsafe_code)]\nmod tsonic_driver {\n");
    out.text("    use std::{cell::{Cell, OnceCell}, future::Future, pin::Pin, rc::Rc, sync::Arc, task::{Context, Poll, Wake, Waker}};\n");
    out.text("    use tsonic_runtime::{Failure, task::{Delivery, close_frame}};\n");
    wakeRight(out, row);
    enter(out, row);
    out.text("    pub(super) fn stop(ticket: u64) -> Result<(), Failure> {\n        ");
    driverResult(out, row.entries.stop, "(ticket)");
    out.text("\n    }\n");
    out.text("    pub(super) fn run(offer: impl Fn(&Failure, bool) -> Result<bool, Failure> + 'static) -> Result<i32, Failure> {\n");
    out.text("        let listener = ");
    out.text(row.offer);
    out.text("::new(offer);\n        ");
    driverResult(out, row.entries.run, "(listener)");
    out.text("\\n    }\\n");
    if (out.driver) application(out);
    out.text("}\\n");
}

// The common loop is itself an executor-local owner. It exists before
// the first turn and outlives the last handler and terminal failure.
function application(out: mut<Writer>): void {
    out.text("    use std::{cell::RefCell, io::Write, process::ExitCode};\n");
    out.text("    type End = fn() -> Result<(), Failure>;\n");
    out.text("    thread_local! { static ENDS: RefCell<Option<Vec<End>>> = const { RefCell::new(None) }; }\n");
    out.text("    pub(super) fn require(site: &'static str) -> Result<(), Failure> {\n");
    out.text("        if ENDS.with_borrow(Option::is_some) { Ok(()) }\n");
    out.text("        else { Err(Failure::new(\"No active executor\".into(), site)) }\n    }\n");
    out.text("    pub(super) fn at_end(end: End) -> Result<(), Failure> {\n");
    out.text("        ENDS.with_borrow_mut(|ends| match ends { Some(stack) => stack.push(end), None => unreachable!() });\n");
    out.text("        Ok(())\n    }\n");
    out.text("    fn report(error: &Failure) { let _ = writeln!(std::io::stderr(), \"{}\", error); }\n");
    out.text("    pub(super) fn application(entry: impl Future<Output = Delivery<()>> + 'static) -> ExitCode {\n");
    out.text("        ENDS.set(Some(Vec::new()));\n");
    out.text("        let result = enter(entry, Ok, Ok, true, false).and_then(|_| run(|error, _| {\n");
    out.text("            report(error);\n            Ok(false)\n        }));\n");
    out.text("        let mut status = match result { Ok(code) => ExitCode::from(code as u8),\n");
    out.text("            Err(error) => { report(&error); ExitCode::FAILURE }\n        };\n");
    out.text("        while let Some(end) = ENDS.with_borrow_mut(|ends| match ends { Some(stack) => stack.pop(), None => None }) {\n");
    out.text("            if let Err(error) = end() { report(&error); status = ExitCode::FAILURE; }\n        }\n");
    out.text("        ENDS.set(None);\n        status\n    }\n");
}
