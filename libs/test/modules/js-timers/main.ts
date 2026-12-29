import { Timer, queueMicrotask, setImmediate, setInterval, setTimeout } from "js:timers";

export function main(): void {
    const timer = setTimeout(
        move((): void => {}),
        500,
    );
    timer.unref();
    if (timer.hasRef()) {
        throw new Error("unref");
    }
    timer.ref();
    timer.refresh();
    timer.cancel();
    const repeat = setInterval(
        move((): void => {}),
        500,
    );
    repeat.cancel();
    const soon = setImmediate(move((): void => {}));
    soon.cancel();
    if (!timer.cancelled() || !repeat.isClosed() || !soon.cancelled()) {
        throw new Error("cancel");
    }
    queueMicrotask(move((): void => {}));
}

// The checker validates these calls without executing host operations.

function checkTimerCancel(subject: Timer): void {
    subject.cancel();
}
function checkTimerRefresh(subject: Timer): void {
    subject.refresh();
}
function checkTimerHasRef(subject: Timer): void {
    subject.hasRef();
}
function checkTimerRef(subject: Timer): void {
    subject.ref();
}
function checkTimerUnref(subject: Timer): void {
    subject.unref();
}
function checkTimerIsClosed(subject: Timer): void {
    subject.isClosed();
}
function checkTimerCancelled(subject: Timer): void {
    subject.cancelled();
}
function checkQueueMicrotask(callback: owned<() => void>): void {
    queueMicrotask(move(callback));
}
function checkSetImmediate(callback: owned<() => void>): void {
    setImmediate(move(callback));
}

function checkSetInterval(callback: owned<() => void>, milliseconds: uint32): void {
    setInterval(move(callback), milliseconds);
}

function checkSetTimeout(callback: owned<() => void>, milliseconds: uint32): void {
    setTimeout(move(callback), milliseconds);
}
