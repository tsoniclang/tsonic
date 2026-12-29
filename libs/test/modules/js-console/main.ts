import { console } from "js:console";

export function main(): void {
    console.assert(true);
    console.log("ok");
    console.info("info");
    console.warn("warn");
    console.error("error");
    console.debug("debug");
}

// The checker validates these calls without executing host operations.

function checkConsoleLog(): void {
    console.log();
}
function checkConsoleError(): void {
    console.error();
}
function checkConsoleWarn(): void {
    console.warn();
}
function checkConsoleInfo(): void {
    console.info();
}
function checkConsoleDebug(): void {
    console.debug();
}
function checkConsoleTrace(): void {
    console.trace();
}
function checkConsoleAssert(condition: boolean): void {
    console.assert(condition);
}
function checkConsoleCount(): void {
    console.count();
}
function checkConsoleCountReset(): void {
    console.countReset();
}
function checkConsoleTime(): void {
    console.time();
}
function checkConsoleTimeLog(): void {
    console.timeLog();
}
function checkConsoleTimeEnd(): void {
    console.timeEnd();
}
function checkConsoleGroup(): void {
    console.group();
}
function checkConsoleGroupCollapsed(): void {
    console.groupCollapsed();
}
function checkConsoleGroupEnd(): void {
    console.groupEnd();
}
function checkConsoleDir(text: string): void {
    console.dir(text);
}
