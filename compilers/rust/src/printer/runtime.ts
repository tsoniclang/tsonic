import { concat } from "../platform/format.js";
import { Error, type mut, type uint32 } from "@platform/core";
import type { AtomicMethod, OwnerSlot, RuntimeOperation } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import type { Parameter, WorkerCall } from "../tree/type.js";
import { binding } from "./names.js";
import { printType, releaseArgument } from "./types.js";
import { quote } from "./words.js";
import type { Writer } from "./writer.js";

function input(tree: Tree, row: RuntimeOperation, index: uint32): Parameter {
    return tree.parameters.at(tree.parameters.item(row.inputs, index));
}

function argument(tree: Tree, row: RuntimeOperation, index: uint32): string {
    return binding(tree, input(tree, row, index).name);
}

function allocation(out: mut<Writer>, tree: Tree, row: RuntimeOperation): void {
    const element = row.element;
    if (element === null) {
        throw new Error("Missing allocation element");
    }
    const release = row.key === "pointer.freeBlock";
    out.text("{ let layout = std::alloc::Layout::array::<");
    printType(out, tree, element);
    out.text(">(");
    out.text(argument(tree, row, release ? 1 : 0));
    if (release) {
        out.text(' as usize).expect("original allocation layout"); if layout.size() != 0 { ');
        out.text("// SAFETY: the caller returns this live allocation once with the original count.");
        out.line();
        out.text("unsafe { std::alloc::dealloc(");
        out.text(argument(tree, row, 0));
        out.text(".as_ptr().cast(), layout) } } }");
    } else {
        out.text(' as usize).map_err(|_| tsonic_runtime::Failure::new("Allocation size overflow".into(), ');
        quote(out, row.site);
        out.text("))?; if layout.size() == 0 { core::ptr::NonNull::dangling() } else { ");
        out.text("// SAFETY: Layout::array checked alignment and extent. The byte count is positive.");
        out.line();
        out.text("core::ptr::NonNull::new(unsafe { std::alloc::alloc(layout) }.cast())");
        out.text('.ok_or_else(|| tsonic_runtime::Failure::new("Allocation failed".into(), ');
        quote(out, row.site);
        out.text("))? } }");
    }
}

function transfer(out: mut<Writer>, tree: Tree, row: RuntimeOperation): void {
    const first = argument(tree, row, 0);
    if (row.key === "pointer.copyPrefix") {
        out.text("// SAFETY: the source prefix is initialized and disjoint from the exclusive destination.");
        out.line();
        out.text("unsafe { core::ptr::copy_nonoverlapping(");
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
        out.text("{ let value = ");
        if (value.type.name === "&") {
            out.text("*");
        }
        out.text(binding(tree, value.name));
        out.text("; // SAFETY: the caller provides one aligned exclusive slot. The value is complete.");
        out.line();
        out.text("unsafe { ");
        out.text(first);
        out.text(".write(value) } }");
    } else {
        throw new Error("Unknown runtime operation");
    }
}

function address(out: mut<Writer>, tree: Tree, row: RuntimeOperation): void {
    const first = argument(tree, row, 0);
    if (row.key === "pointer.address") {
        out.text("core::ptr::NonNull::from(");
        out.text(first);
        out.text(").cast()");
    } else if (row.key === "pointer.view") {
        out.text("core::ptr::slice_from_raw_parts(");
        out.text(first);
        out.text(".as_ptr(), ");
        out.text(argument(tree, row, 1));
        out.text(" as usize)");
    } else if (row.key === "pointer.edit") {
        out.text("core::ptr::slice_from_raw_parts_mut(");
        out.text(first);
        out.text(".as_ptr().wrapping_add(");
        out.text(argument(tree, row, 1));
        out.text(" as usize), ");
        out.text(argument(tree, row, 2));
        out.text(" as usize)");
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

function badDescriptor(out: mut<Writer>, site: string): void {
    out.text('tsonic_runtime::Failure::new("EBADF: Bad file descriptor".into(), ');
    quote(out, site);
    out.text(")");
}

function endpoint(out: mut<Writer>, tree: Tree, row: RuntimeOperation): void {
    const input = argument(tree, row, 0);
    if (row.key === "io.adopt" || row.key === "io.standard") {
        const standard = row.key === "io.standard";
        if (standard) {
            out.text("{ let fd = ");
            out.text(input);
            out.text("; if !(0..=2).contains(&fd) { return Err(");
            badDescriptor(out, row.site);
            out.text("); } ");
        }
        out.text(
            "crate::tsonic_types::IoEndpoint(std::sync::Arc::new(std::sync::Mutex::new(Some(crate::tsonic_types::IoPayload::",
        );
        if (standard) {
            out.text("Standard(fd))))) }");
        } else {
            out.text(tree.usage.readsFile ? "File(std::sync::Arc::new(" : "File { _file: std::sync::Arc::new(");
            out.text(input);
            out.text(tree.usage.readsFile ? ".0))))))" : ".0) }))))");
        }
    } else if (row.key === "io.acquire" || row.key === "io.close") {
        out.text("{ let claim = ");
        out.text(input);
        out.text(".0.lock().unwrap()");
        out.text(row.key === "io.acquire" ? ".clone()" : ".take()");
        out.text(".ok_or_else(|| ");
        badDescriptor(out, row.site);
        out.text(")?; ");
        out.text(row.key === "io.acquire" ? "tsonic_runtime::Native(claim) }" : "drop(claim) }");
    } else {
        const number = row.key === "io.descriptor";
        const file = tree.usage.file;
        out.text(file || tree.usage.standard ? "match " : "match *");
        out.text(input);
        out.text(" { ");
        if (file) {
            out.text("crate::tsonic_types::IoPayload::File(file) => ");
            out.text(
                number ? "std::os::fd::AsRawFd::as_raw_fd(file.as_ref()), " : "core::ptr::from_ref(file.as_ref()), ",
            );
        }
        if (tree.usage.standard) {
            out.text("crate::tsonic_types::IoPayload::Standard(");
            if (number) {
                out.text("fd) => *fd");
            } else {
                out.text("_) => return Err(");
                badDescriptor(out, row.site);
                out.text(")");
            }
        }
        out.text(" }");
    }
}

export function damaged(out: mut<Writer>, message: string): void {
    out.text('{ use std::io::Write; let _ = writeln!(std::io::stderr(), "{}", ');
    out.text(message);
    out.text("); std::process::abort() }");
}

function performJob(out: mut<Writer>, worker: WorkerCall): void {
    out.text(
        worker.plain ? "let answer = Ok::<_, tsonic_runtime::Failure>(job.call()); " : "let answer = job.call(); ",
    );
    out.text("if let Err(error) = tsonic_runtime::TryRelease::try_release(job) { ");
    out.text("let mut end = Err(error); if let Ok(value) = answer { ");
    out.text("tsonic_runtime::remember(&mut end, tsonic_runtime::Owned::new(value");
    releaseArgument(out, worker.result);
    out.text(").release()); } return Err(end.unwrap_err()); } ");
}

function startThread(out: mut<Writer>, tree: Tree, row: RuntimeOperation, worker: WorkerCall): void {
    out.text("{ let slot = std::sync::Arc::new(std::sync::Mutex::new(Some(");
    out.text(argument(tree, row, 0));
    out.text("))); let work = slot.clone(); ");
    out.text("match std::thread::Builder::new().spawn(move || { ");
    out.text("let mut job = work.lock().unwrap().take().unwrap(); ");
    performJob(out, worker);
    out.text("Ok(tsonic_runtime::Owned::new(answer?");
    releaseArgument(out, worker.result);
    out.text(")) }) { Ok(handle) => tsonic_runtime::Native(handle), Err(error) => { ");
    out.text("let job = slot.lock().unwrap().take().unwrap(); ");
    out.text("tsonic_runtime::TryRelease::try_release(job)?; ");
    out.text("return Err(tsonic_runtime::Failure::new(error.to_string().into(), ");
    quote(out, row.site);
    out.text(")) } } }");
}

export function runtimeExpression(out: mut<Writer>, tree: Tree, row: RuntimeOperation): void {
    const worker = row.worker;
    if (row.key === "thread.join") {
        out.text("{ let outcome = ");
        out.text(argument(tree, row, 0));
        out.text(".0.join().unwrap_or_else(|panic| std::panic::resume_unwind(panic))?; ");
        out.text("// SAFETY: the unique join passes the entire release obligation to the checked result.");
        out.line();
        out.text("unsafe { outcome.transfer() } }");
    } else if (worker !== null) {
        if (row.key === "thread.spawn") {
            return startThread(out, tree, row, worker);
        }
        out.text("crate::tsonic_driver::spawn(");
        out.text(argument(tree, row, 0));
        out.text(", |mut job| { ");
        performJob(out, worker);
        out.text("answer }");
        releaseArgument(out, worker.result);
        out.text(")?");
    } else if (row.key === "target.linux") {
        out.text('cfg!(target_os = "linux")');
    } else if (row.key === "task.background") {
        out.text("crate::tsonic_driver::background(");
        out.text(argument(tree, row, 0));
        out.text(")?");
    } else if (row.key === "task.suspend") {
        out.text("crate::tsonic_driver::suspend(");
        out.text(argument(tree, row, 0));
        out.text(", ");
        out.text(argument(tree, row, 1));
        if (row.inputs.count === 2) {
            out.text(", None)?");
        } else {
            out.text(", Some(");
            out.text(argument(tree, row, 2));
            out.text("))?");
        }
    } else if (row.key === "failure.claim") {
        out.text("!std::mem::replace(&mut ");
        out.text(argument(tree, row, 0));
        out.text(".offered, true)");
    } else if (row.key === "failure.detail") {
        out.text(concat(argument(tree, row, 0), ".field3.clone()"));
    } else if (row.key === "failure.damaged") {
        damaged(out, concat(argument(tree, row, 0), ".as_str()"));
    } else if (row.key === "loop.idle") {
        out.text("{ tsonic_runtime::start::require(");
        quote(out, row.site);
        out.text(")?; i64::try_from(tsonic_runtime::wait::idle_time().as_nanos()).unwrap_or(i64::MAX) }");
    } else if (row.key === "diagnostics.stack") {
        out.text("tsonic_runtime::Text::from(std::backtrace::Backtrace::force_capture().to_string())");
    } else if (row.key === "pointer.heapAllocate" || row.key === "pointer.freeBlock") {
        allocation(out, tree, row);
    } else if (row.key === "pointer.cast") {
        const element = row.element;
        if (element === null) {
            throw new Error("Missing pointer cast element");
        }
        out.text(argument(tree, row, 0));
        out.text(".cast::<");
        printType(out, tree, element);
        out.text(">()");
    } else if (
        row.key === "io.adopt" ||
        row.key === "io.acquire" ||
        row.key === "io.close" ||
        row.key === "io.standard" ||
        row.key === "io.file" ||
        row.key === "io.descriptor"
    ) {
        endpoint(out, tree, row);
    } else {
        address(out, tree, row);
    }
}

export function atomicEnd(out: mut<Writer>, row: AtomicMethod): void {
    out.text(concat("std::sync::atomic::Ordering::", row.success));
    const failure = row.failure;
    if (failure !== null) {
        out.text(concat(", std::sync::atomic::Ordering::", failure));
    }
    out.text(")");
    if (row.name === "compare_exchange") {
        out.text(".unwrap_or_else(core::convert::identity)");
    }
    if (row.pointer && row.name !== "store") {
        out.text(').expect("non-null atomic pointer")');
    }
}

export function slotStart(out: mut<Writer>, tree: Tree, row: OwnerSlot): void {
    if (row.scope === 2) {
        const inner = row.owner.inner;
        if (inner === null) {
            throw new Error("Missing thread slot payload");
        }
        out.text("{ std::thread_local! { static KEY: ");
        out.text(row.owner.name);
        out.text("Slot<");
        printType(out, tree, tree.types.at(inner));
        out.text("> = const { tsonic_runtime::shared::thread_key() }; } ");
        out.text("let result = tsonic_runtime::shared::thread_slot(&KEY, || (");
        return;
    }
    if (row.scope === 1) {
        out.text("{ std::thread_local! { static OWNER: std::cell::RefCell<Option<");
        printType(out, tree, row.owner);
        out.text(">> = const { std::cell::RefCell::new(None) }; ");
        out.text("static ACTIVE: std::cell::Cell<bool> = const { std::cell::Cell::new(false) }; } ");
        const driver = out.driver;
        out.text(
            driver ? "let result = crate::tsonic_driver::require(" : "let result = tsonic_runtime::start::require(",
        );
        quote(out, row.site);
        out.text(").and_then(|()| { if let Some(owner) = OWNER.with_borrow(Clone::clone) { return Ok(owner); } ");
        out.text(
            'if ACTIVE.replace(true) { return Err(tsonic_runtime::Failure::new("Recursive executor slot initialization".into(), ',
        );
        quote(out, row.site);
        out.text(")); } let attempt = ");
        return;
    }
    out.text("{ static OWNER: std::sync::OnceLock<");
    printType(out, tree, row.owner);
    out.text("> = std::sync::OnceLock::new(); ");
    out.text("static GATE: std::sync::Mutex<()> = std::sync::Mutex::new(()); ");
    out.text("std::thread_local! { static ACTIVE: std::cell::Cell<bool> = const { std::cell::Cell::new(false) }; } ");
    out.text("let result = if let Some(owner) = OWNER.get() { Ok(owner.clone()) } else if ACTIVE.get() { ");
    out.text('Err(tsonic_runtime::Failure::new("Recursive process slot initialization".into(), ');
    quote(out, row.site);
    out.text(")) } else { let _gate = GATE.lock().unwrap(); ");
    out.text("if let Some(owner) = OWNER.get() { Ok(owner.clone()) } else { ACTIVE.set(true); let attempt = ");
}

export function slotEnd(out: mut<Writer>, tree: Tree, row: OwnerSlot): void {
    if (row.scope === 2) {
        out.text(").map(");
        out.text(row.allocate);
        out.text("), ");
        quote(out, row.site);
        out.text("); ");
    } else {
        out.text("; ACTIVE.set(false); ");
    }
    if (row.scope === 1) {
        out.text("let value = attempt?; ");
        const driver = out.driver;
        out.text(driver ? "crate::tsonic_driver::at_end(" : "tsonic_runtime::wait::at_end(");
        out.text("|| OWNER.take().map_or(Ok(()), tsonic_runtime::TryRelease::try_release))?; ");
        out.text("let owner = ");
        out.text(row.allocate);
        out.text("(value); OWNER.set(Some(owner.clone())); Ok(owner) }); ");
    } else if (row.scope === 0) {
        out.text("attempt.map(|value| OWNER.get_or_init(|| ");
        out.text(row.allocate);
        out.text("(value)).clone()) } }; ");
    }
    out.text("tsonic_runtime::TryRelease::try_release(");
    out.text(binding(tree, row.factory));
    out.text(")?; result? }");
}

// Convert precisely at the foreign boundary. NonNull's null niche
// represents absence in both the result and an initialized output slot.
export function addressStart(out: mut<Writer>, name: string): void {
    if (name === "raw-output") {
        out.text("core::ptr::from_mut");
    }
    if (name === "raw-result" || name === "raw-constant") {
        out.text("core::ptr::NonNull::new(");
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
        out.text(".map_or(core::ptr::null_mut(), |p| p.as_ptr().cast())");
    } else if (name === "raw-store-const") {
        out.text(".map_or(core::ptr::null(), |p| p.as_ptr().cast_const().cast())");
    }
}
