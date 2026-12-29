import { TimerOptions, setImmediate, setInterval, setTimeout } from "node:timers/promises";

export async function main(): Task<void> {
    await setImmediate();
    await setTimeout(1);
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkTimerOptionsFields(subject: TimerOptions): void {
    observe(subject.ref);
}
function checkTimerOptionsConstruction(): void {
    new TimerOptions();
}
function checkSetImmediate(): void {
    setImmediate();
}
function checkSetInterval(milliseconds: uint32): void {
    setInterval(milliseconds);
}
function checkSetTimeout(milliseconds: uint32): void {
    setTimeout(milliseconds);
}
