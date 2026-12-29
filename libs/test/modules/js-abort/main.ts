import { AbortController, AbortSignal } from "js:abort";

export function main(): void {
    let c = new AbortController();
    if (c.signal.aborted()) {
        throw new Error("initial");
    }
    c.signal.throwIfAborted();
    c.abort("closed");
    if (!c.signal.aborted() || (c.signal.reason() ?? "") !== "closed") {
        throw new Error("first");
    }
    c.abort();
    if ((c.signal.reason() ?? "") !== "closed" || !AbortSignal.abort().aborted()) {
        throw new Error("second");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkAbortControllerFields(subject: AbortController): void {
    observe(subject.signal);
}
function checkAbortControllerConstruction(): void {
    new AbortController();
}
function checkAbortControllerAbort(subject: mut<AbortController>): void {
    subject.abort();
}
function checkAbortSignalAbort(): void {
    AbortSignal.abort();
}
function checkAbortSignalTimeout(milliseconds: uint32): void {
    AbortSignal.timeout(milliseconds);
}
function checkAbortSignalAny(signals: Slice<AbortSignal>): void {
    AbortSignal.any(signals);
}
function checkAbortSignalAborted(subject: AbortSignal): void {
    subject.aborted();
}
function checkAbortSignalReason(subject: AbortSignal): void {
    subject.reason();
}
function checkAbortSignalThrowIfAborted(subject: AbortSignal): void {
    subject.throwIfAborted();
}

function checkAbortSignalOnAbort(subject: mut<AbortSignal>, listener: owned<() => void>): void {
    subject.onAbort(move(listener));
}
