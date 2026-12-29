import { WindowSize, isatty } from "node:tty";

export function main(): void {
    if (isatty(-1)) {
        throw new Error("invalid fd");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkWindowSizeFields(subject: WindowSize): void {
    observe(subject.columns);
    observe(subject.rows);
}

function checkWindowSizeConstruction(columns: uint32, rows: uint32): void {
    new WindowSize(columns, rows);
}
function checkIsatty(fd: int32): void {
    isatty(fd);
}
