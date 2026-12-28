import type { Usage } from "../tree/usage.js";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { decimal } from "../platform/format.js";
import { Invoke } from "../tree/expression.js";
import { type PinnedFrame, directSequence, immediateTask, pinAsyncSequence, pinSequence, runningLocal, runningIndependent } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { expression } from "./code.js";
import { taskResult } from "./types.js";
import { binding } from "./names.js";
import type { WorkerEntries, Driver, DriverCall, Subscription } from "../tree/item.js";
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
    out.text("        future: Pin<Box<F>>, release: fn(T) -> Result<(), Failure>,\n");
    out.text("        consume: impl FnOnce(Delivery<T>) -> Result<(), Failure> + 'static, main: bool, independent: bool,\n");
    out.text("    ) -> Result<u64, Failure> {\n");
    out.text("        let frame = Rc::new(Cell::new(Some((future, consume))));\n");
    out.text("        let active = frame.clone();\n");
    out.text("        let right = Rc::new(OnceCell::<Waker>::new());\n");
    out.text("        let poll = right.clone();\n        let resume = ");
    out.text(row.resume);
    out.text("::new(move || {\n");
    out.text("            let (mut future, consume) = active.take().expect(\"resumed inactive frame\");\n");
    out.text("            let mut cx = Context::from_waker(poll.get().expect(\"poll before registration\"));\n");
    out.text("            match Pin::as_mut(&mut future).poll(&mut cx) {\n");
    out.text("                Poll::Pending => { active.set(Some((future, consume))); Ok(false) }\n");
    out.text("                Poll::Ready(result) => consume(result).map(|()| true),\n");
    out.text("            }\n        });\n        let pending = frame.clone();\n        let end = ");
    out.text(row.end);
    out.text("::new(move || match pending.take() {\n");
    out.text("            Some((mut future, _)) => close_frame(Pin::as_mut(&mut future), release),\n");
    out.text("            None => Ok(()),\n        });\n");
    out.text("        let registration: Result<_, Failure> = (|| {\n            let port = ");
    out.text(row.entries.port.path);
    out.text(row.entries.port.fails ? "()?;\n" : "();\n");
    out.text("            let ticket = ");
    out.text(row.entries.enter.path);
    out.text("(resume, end, main, independent)");
    out.text(row.entries.enter.fails ? "?;\n" : ";\n");
    out.text("            Ok((port, ticket))\n        })();\n");
    out.text("        let (port, ticket) = match registration {\n");
    out.text("            Ok(pair) => pair,\n            Err(error) => {\n");
    out.text("                if let Some((mut future, _)) = frame.take() { close_frame(Pin::as_mut(&mut future), release)?; }\n");
    out.text("                return Err(error);\n            }\n        };\n");
    out.text("        right.set(Waker::from(Arc::new(Right { port, ticket }))).expect(\"duplicate ticket\");\n");
    out.text("        Ok(ticket)\n    }\n");
}

export function printDriver(out: mut<Writer>, row: Driver, usage: Usage): void {
    out.text("#[forbid(unsafe_code)]\nmod tsonic_driver {\n");
    out.text("    use std::{cell::{Cell, OnceCell}, future::Future, pin::Pin, rc::Rc, sync::Arc, task::{Context, Poll, Wake, Waker}};\n");
    out.text("    use tsonic_runtime::{Failure, task::{Delivery, close_frame}};\n");
    wakeRight(out, row);
    enter(out, row);
    out.text("    pub(super) fn stop(ticket: u64) -> Result<(), Failure> {\n        ");
    driverResult(out, row.entries.stop, "(ticket)");
    out.text("\n    }\n");
    out.text("    pub(super) fn run() -> Result<i32, Failure> {\n        ");
    driverResult(out, row.entries.run, "()");
    out.text("\n    }\n");
    if (out.driver) {
        reply(out);
        taskMethods(out, usage);
        beginTask(out);
        if (usage.background) background(out, row);
        const wait = row.subscription;
        if (wait !== null) suspension(out, row, wait);
        const calls = row.blocking;
        if (calls !== null) {
            workCell(out);
            runWork(out);
            workerPoll(out, calls);
            startWork(out);
        }
        application(out);
    }
    out.text("}\n");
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
    out.text("        let result = enter(Box::pin(entry), Ok, |result| finish(result, Ok), true, false).and_then(|_| run());\n");
    out.text("        let mut status = match result { Ok(code) => ExitCode::from(code as u8),\n");
    out.text("            Err(error) => { report(&error); ExitCode::FAILURE }\n        };\n");
    out.text("        while let Some(end) = ENDS.with_borrow_mut(|ends| match ends { Some(stack) => stack.pop(), None => None }) {\n");
    out.text("            if let Err(error) = end() { report(&error); status = ExitCode::FAILURE; }\n        }\n");
    out.text("        ENDS.set(None);\n        status\n    }\n");
}

function reply(out: mut<Writer>): void {
    out.text("    fn finish<T>(answer: Delivery<T>, release: fn(T) -> Result<(), Failure>) -> Result<(), Failure> {\n");
    out.text("        match answer {\n");
    out.text("            Delivery::Delivered(value) => release(value),\n");
    out.text("            Delivery::Failed(error) => Err(error),\n");
    out.text("            Delivery::Closed(result) => result,\n");
    out.text("        }\n");
    out.text("    }\n");
    out.text("    struct Reply<T> {\n");
    out.text("        answer: Cell<Option<Delivery<T>>>,\n");
    out.text("        wake: Cell<Option<Waker>>,\n");
    out.text("        detached: Cell<bool>,\n");
    out.text("        release: fn(T) -> Result<(), Failure>,\n");
    out.text("    }\n");
    out.text("    impl<T> Reply<T> {\n");
    out.text("        fn new(release: fn(T) -> Result<(), Failure>) -> Self {\n");
    out.text("            Self { answer: Cell::new(None), wake: Cell::new(None), detached: Cell::new(false), release }\n");
    out.text("        }\n");
    out.text("        fn publish(&self, answer: Delivery<T>) -> Result<(), Failure> {\n");
    out.text("            if self.detached.get() { return finish(answer, self.release); }\n");
    out.text("            self.answer.set(Some(answer));\n");
    out.text("            if let Some(wake) = self.wake.take() { wake.wake(); }\n");
    out.text("            Ok(())\n");
    out.text("        }\n");
    out.text("    }\n");
    out.text("    type Ticket = (u64, fn(u64) -> Result<(), Failure>);\n");
    out.text("    pub struct Task<T: 'static> {\n");
    out.text("        reply: Rc<Reply<T>>,\n");
    out.text("        ticket: Option<Ticket>,\n");
    out.text("    }\n");
}

function taskMethods(out: mut<Writer>, usage: Usage): void {
    out.text("    impl<T: 'static> Task<T> {\n");
    if (usage.wait) {
        out.text("        pub async fn wait(mut self) -> Delivery<T> {\n");
        out.text("            std::future::poll_fn(|cx| {\n");
        out.text("                if tsonic_runtime::task::closing(cx) { return Poll::Ready(Delivery::Closed(self.finish())); }\n");
        out.text("                if let Some(answer) = self.reply.answer.take() {\n");
        out.text("                    self.ticket = None;\n");
        out.text("                    return Poll::Ready(answer);\n");
        out.text("                }\n");
        out.text("                self.reply.wake.set(Some(cx.waker().clone()));\n");
        out.text("                Poll::Pending\n");
        out.text("            }).await\n");
        out.text("        }\n");
    }
    out.text("        fn finish(&mut self) -> Result<(), Failure> {\n");
    out.text("            let ticket = self.ticket.take();\n");
    out.text("            self.reply.wake.set(None);\n");
    out.text("            match self.reply.answer.take() {\n");
    out.text("                Some(Delivery::Failed(_)) => Ok(()),\n");
    out.text("                Some(answer) => finish(answer, self.reply.release),\n");
    out.text("                None => ticket.map_or(Ok(()), |(id, close)| close(id)),\n");
    out.text("            }\n");
    out.text("        }\n");
    out.text("        pub fn close(mut self) -> Result<(), Failure> { self.finish() }\n");
    if (usage.background || usage.launch) {
        out.text("        fn detach(mut self) -> Result<impl Fn() -> Result<(), Failure>, Failure> {\n");
        out.text("            self.reply.wake.set(None);\n");
        out.text("            let ticket = Cell::new(self.ticket.take());\n");
        out.text("            let live = Rc::downgrade(&self.reply);\n");
        out.text("            if let Some(answer) = self.reply.answer.take() {\n");
        out.text("                ticket.set(None);\n");
        out.text("                let release = self.reply.release;\n");
        out.text("                enter(Box::pin(async move { answer }), release, move |value| finish(value, release), false, false)?;\n");
        out.text("            } else {\n");
        out.text("                self.reply.detached.set(true);\n");
        out.text("            }\n");
        out.text("            Ok(move || match (ticket.take(), live.upgrade()) {\n");
        out.text("                (Some((id, close)), Some(_)) => close(id),\n");
        out.text("                _ => Ok(()),\n");
        out.text("            })\n");
        out.text("        }\n");
    }
    if (usage.launch) {
        out.text("        pub fn background(self, site: &'static str) -> Result<(), Failure> {\n");
        out.text("            require(site)?;\n");
        out.text("            self.detach().map(drop)\n");
        out.text("        }\n");
    }
    out.text("    }\n");
    out.text("    impl<T> Drop for Task<T> {\n");
    out.text("        fn drop(&mut self) { if let Err(error) = self.finish() { report(&error); } }\n");
    out.text("    }\n");
    out.text("    impl<T> tsonic_runtime::Release for Task<T> {\n");
    out.text("        fn release(self) { self.close().expect(\"infallible task close\"); }\n");
    out.text("    }\n");
    out.text("    impl<T> tsonic_runtime::TryRelease for Task<T> {\n");
    out.text("        fn try_release(self) -> Result<(), Failure> { self.close() }\n");
    out.text("    }\n");
}

function beginTask(out: mut<Writer>): void {
    out.text("    pub(super) fn begin<T: 'static>(\n");
    out.text("        future: impl Future<Output = Delivery<T>> + 'static,\n");
    out.text("        release: fn(T) -> Result<(), Failure>,\n");
    out.text("        site: &'static str,\n");
    out.text("    ) -> Result<Task<T>, Failure> {\n");
    out.text("        require(site)?;\n");
    out.text("        let reply = Rc::new(Reply::new(release));\n");
    out.text("        let mut future = Box::pin(future);\n");
    out.text("        if let Poll::Ready(answer) = Pin::as_mut(&mut future).poll(&mut Context::from_waker(Waker::noop())) {\n");
    out.text("            reply.publish(answer)?;\n");
    out.text("            return Ok(Task { reply, ticket: None });\n        }\n");
    out.text("        let target = reply.clone();\n");
    out.text("        let ticket = enter(future, release, move |answer| target.publish(answer), false, false)?;\n");
    out.text("        Ok(Task { reply, ticket: Some((ticket, stop)) })\n");
    out.text("    }\n");
    out.text("    #[allow(dead_code)]\n    pub(super) fn begin_with<T: 'static, U: 'static>(\n");
    out.text("        future: impl Future<Output = Delivery<U>> + 'static,\n");
    out.text("        convert: impl FnOnce(U) -> Delivery<T> + 'static,\n");
    out.text("        release: fn(T) -> Result<(), Failure>,\n");
    out.text("        site: &'static str,\n");
    out.text("    ) -> Result<Task<T>, Failure> {\n");
    out.text("        begin(async move {\n");
    out.text("            match future.await {\n");
    out.text("                Delivery::Delivered(value) => tsonic_runtime::native(|| convert(value)),\n");
    out.text("                Delivery::Failed(error) => Delivery::Failed(error),\n");
    out.text("                Delivery::Closed(end) => Delivery::Closed(end),\n");
    out.text("            }\n");
    out.text("        }, release, site)\n");
    out.text("    }\n");
}

function background(out: mut<Writer>, row: Driver): void {
    out.text("    pub(super) fn background(task: Task<()>) -> Result<");
    out.text(row.end);
    out.text(", Failure> { Ok(");
    out.text(row.end);
    out.text("::new(task.detach()?)) }\n");
}

function suspension(out: mut<Writer>, row: Driver, wait: Subscription): void {
    out.text("    fn cancel(ticket: u64) -> Result<(), Failure> { ");
    driverResult(out, wait.cancel, "(ticket)");
    out.text(" }\n    pub(super) fn suspend(register: ");
    out.text(wait.register);
    out.text(", detach: ");
    out.text(row.end);
    out.text(", referenced: Option<");
    out.text(row.resume);
    out.text(">) -> Result<Task<()>, Failure> {\n        let ticket = ");
    out.text(wait.current.path);
    out.text(wait.current.fails ? "()?;\n" : "();\n");
    out.text("        let reply = Rc::new(Reply::new(Ok));\n");
    out.text("        if ticket != 0 {\n            let port = ");
    out.text(row.entries.port.path);
    out.text(row.entries.port.fails ? "()?;\n" : "();\n");
    out.text("            reply.wake.set(Some(Waker::from(Arc::new(Right { port, ticket }))));\n        }\n");
    out.text("        let target = reply.clone();\n        let deliver = ");
    out.text(wait.deliver);
    out.text("::new(move |error| target.publish(match error {\n");
    out.text("            Some(error) => Delivery::Failed(error), None => Delivery::Delivered(()),\n");
    out.text("        }));\n        let id = ");
    out.text(wait.subscribe.path);
    out.text("(register, detach, referenced, deliver)");
    out.text(wait.subscribe.fails ? "?;\n" : ";\n");
    out.text("        Ok(Task { reply, ticket: Some((id, cancel)) })\n    }\n");
}

function workCell(out: mut<Writer>): void {
    out.text("    type EndValue<T> = fn(T) -> Result<(), Failure>;\n");
    out.text("    type Job<I, O, T> = Arc<std::sync::Mutex<Work<I, O, T>>>;\n");
    out.text("    enum Phase<I, O, T> { Queued(I, O), Running, Ready(Result<T, Failure>), Retired }\n");
    out.text("    struct Work<I, O, T> { phase: Phase<I, O, T>, wake: Option<Waker> }\n");
    out.text("    fn retire<I, O: tsonic_runtime::TryRelease, T>(\n");
    out.text("        job: &Job<I, O, T>, discard: EndValue<I>, release: EndValue<T>,\n");
    out.text("    ) -> Result<(), Failure> {\n");
    out.text("        let phase = {\n");
    out.text("            let mut cell = job.lock().unwrap();\n");
    out.text("            cell.wake = None;\n");
    out.text("            std::mem::replace(&mut cell.phase, Phase::Retired)\n");
    out.text("        };\n");
    out.text("        match phase {\n");
    out.text("            Phase::Queued(input, operation) => {\n");
    out.text("                let mut end = operation.try_release();\n");
    out.text("                tsonic_runtime::remember(&mut end, discard(input));\n");
    out.text("                end\n");
    out.text("            }\n");
    out.text("            Phase::Ready(Ok(value)) => release(value),\n");
    out.text("            _ => Ok(()),\n");
    out.text("        }\n");
    out.text("    }\n");
}

function runWork(out: mut<Writer>): void {
    out.text("    fn perform<I, O: tsonic_runtime::TryRelease, T>(\n");
    out.text("        job: Job<I, O, T>, call: fn(&O, I) -> Result<T, Failure>, release: EndValue<T>,\n");
    out.text("    ) {\n");
    out.text("        let (input, operation) = {\n");
    out.text("            let mut cell = job.lock().unwrap();\n");
    out.text("            if matches!(cell.phase, Phase::Retired) { return; }\n");
    out.text("            let Phase::Queued(input, operation) = std::mem::replace(&mut cell.phase, Phase::Running)\n");
    out.text("                else { unreachable!() };\n");
    out.text("            (input, operation)\n");
    out.text("        };\n");
    out.text("        let answer = call(&operation, input);\n");
    out.text("        let result = match operation.try_release() {\n");
    out.text("            Ok(()) => answer,\n");
    out.text("            Err(error) => {\n");
    out.text("                let mut end = Err(error);\n");
    out.text("                if let Ok(value) = answer { tsonic_runtime::remember(&mut end, release(value)); }\n");
    out.text("                Err(end.unwrap_err())\n");
    out.text("            }\n");
    out.text("        };\n");
    out.text("        let wake = {\n");
    out.text("            let mut cell = job.lock().unwrap();\n");
    out.text("            if matches!(cell.phase, Phase::Retired) {\n");
    out.text("                drop(cell);\n");
    out.text("                if let Ok(value) = result { if let Err(error) = release(value) { report(&error); } }\n");
    out.text("                return;\n");
    out.text("            }\n");
    out.text("            cell.phase = Phase::Ready(result);\n");
    out.text("            cell.wake.take()\n");
    out.text("        };\n");
    out.text("        if let Some(right) = wake { right.wake(); }\n");
    out.text("    }\n");
}

function workerPoll(out: mut<Writer>, calls: WorkerEntries): void {
    out.text("    fn receive<I, O, T>(job: &Job<I, O, T>, cx: &Context<'_>) -> Result<Poll<Delivery<T>>, Failure> {\n");
    out.text("        let ticket = ");
    out.text(calls.current.path);
    out.text(calls.current.fails ? "()?;\n" : "();\n");
    out.text("        if ticket == 0 { return Err(Failure::new(\"No current frame\".into(), \"task.spawn\")); }\n");
    out.text("        {\n");
    out.text("            let mut cell = job.lock().unwrap();\n");
    out.text("            if matches!(cell.phase, Phase::Ready(_)) {\n");
    out.text("                let Phase::Ready(result) = std::mem::replace(&mut cell.phase, Phase::Retired)\n");
    out.text("                    else { unreachable!() };\n");
    out.text("                return Ok(Poll::Ready(result.into()));\n");
    out.text("            }\n");
    out.text("            cell.wake = Some(cx.waker().clone());\n");
    out.text("        }\n");
    out.text("        ");
    out.text(calls.worker.path);
    out.text(calls.worker.fails ? "()?;\n" : "();\n");
    out.text("        Ok(Poll::Pending)\n");
    out.text("    }\n");
}

function startWork(out: mut<Writer>): void {
    out.text("    pub(super) fn spawn<I: Send + 'static, O: Send + tsonic_runtime::TryRelease + 'static, T: Send + 'static>(\n");
    out.text("        input: I, operation: O, call: fn(&O, I) -> Result<T, Failure>, discard: EndValue<I>, release: EndValue<T>,\n");
    out.text("    ) -> Result<Task<T>, Failure> {\n");
    out.text("        let job = Arc::new(std::sync::Mutex::new(Work { phase: Phase::Queued(input, operation), wake: None }));\n");
    out.text("        let work = job.clone();\n");
    out.text("        if let Err(error) = tsonic_runtime::wait::submit(Box::new(move || perform(work, call, release))) {\n");
    out.text("            retire(&job, discard, release)?;\n");
    out.text("            return Err(error);\n");
    out.text("        }\n");
    out.text("        let pending = std::future::poll_fn(move |cx| {\n");
    out.text("            if tsonic_runtime::task::closing(cx) {\n");
    out.text("                return Poll::Ready(Delivery::Closed(retire(&job, discard, release)));\n");
    out.text("            }\n");
    out.text("            match receive(&job, cx) {\n");
    out.text("                Ok(result) => result,\n");
    out.text("                Err(error) => Poll::Ready(Delivery::Failed(retire(&job, discard, release).err().unwrap_or(error))),\n");
    out.text("            }\n");
    out.text("        });\n");
    out.text("        let reply = Rc::new(Reply::new(release));\n");
    out.text("        let target = reply.clone();\n");
    out.text("        let ticket = enter(Box::pin(pending), release, move |answer| target.publish(answer), false, false)?;\n");
    out.text("        Ok(Task { reply, ticket: Some((ticket, stop)) })\n");
    out.text("    }\n");
}
