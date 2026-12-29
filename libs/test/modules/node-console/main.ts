import { Console, ConsoleOptions } from "node:console";

export async function main(): Task<void> {
    const options = new ConsoleOptions();
    const sink = new Console(options);
    await sink.log("ok");
    await sink.info("info");
    await sink.warn("warn");
    await sink.error("error");
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkConsoleConstruction(options: ConsoleOptions | null): void {
    new Console(options);
}
function checkConsoleLog(subject: Console, message: string): void {
    subject.log(message);
}
function checkConsoleInfo(subject: Console, message: string): void {
    subject.info(message);
}
function checkConsoleWarn(subject: Console, message: string): void {
    subject.warn(message);
}
function checkConsoleError(subject: Console, message: string): void {
    subject.error(message);
}
function checkConsoleDebug(subject: Console, message: string): void {
    subject.debug(message);
}
function checkConsoleTrace(subject: Console, message: string): void {
    subject.trace(message);
}
function checkConsoleDir(subject: Console, message: string): void {
    subject.dir(message);
}

function checkConsoleAssert(subject: Console, condition: boolean, message: string): void {
    subject.assert(condition, message);
}

function checkConsoleCount(subject: Console, label: string): void {
    subject.count(label);
}
function checkConsoleCountReset(subject: Console, label: string): void {
    subject.countReset(label);
}
function checkConsoleGroup(subject: Console, label: string): void {
    subject.group(label);
}
function checkConsoleGroupEnd(subject: Console): void {
    subject.groupEnd();
}
function checkConsoleTime(subject: Console, label: string): void {
    subject.time(label);
}
function checkConsoleTimeLog(subject: Console, label: string): void {
    subject.timeLog(label);
}
function checkConsoleTimeEnd(subject: Console, label: string): void {
    subject.timeEnd(label);
}
function checkConsoleClear(subject: Console): void {
    subject.clear();
}

function checkConsoleOptionsFields(subject: ConsoleOptions): void {
    observe(subject.stdout);
    observe(subject.stderr);
    observe(subject.ignoreErrors);
    observe(subject.colorMode);
}

function checkConsoleOptionsConstruction(): void {
    new ConsoleOptions();
}
