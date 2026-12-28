import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The test application has no imports from the command's private dependency.
// Every installed name here differs from its counterpart in the common library.
const failure = `
export class Missing implements ImplicitlyCopyable {}
export class Taken implements ImplicitlyCopyable {}
export class Detail implements ImplicitlyCopyable {
    readonly kind: Taken | Missing;
    readonly nativeCode: int32 | string | null;
    constructor(kind: Taken | Missing, code: int32 | string | null) {
        this.kind = kind;
        this.nativeCode = code;
    }
}
export class Report {
    readonly text: string;
    readonly place: string;
    offered: boolean;
    readonly detail: Detail | null;
    constructor(text: string, place: string, detail: Detail | null) {
        this.text = text;
        this.place = place;
        this.offered = false;
        this.detail = detail;
    }
}
export function make(text: string, place: string, detail: Detail | null): Report {
    return new Report(text, place, detail);
}`;

const wait = `
export class Handle implements Copyable {
    readonly cell: Shared<Mutex<uint64>>;
    constructor() { this.cell = new Shared<Mutex<uint64>>(new Mutex<uint64>(0)); }
}
export function create(): Handle { return new Handle(); }
export function edit(set: Handle, fd: int32, input: uint64, output: uint64): void {
    if (fd !== 1 || (input !== 0 && output !== 0)) throw new Error("wrong file or directions");
    using guard = set.cell.value.lock();
    guard.value = input === 0 ? output : input;
}
export function park(set: Handle, ms: int32): uint64[] {
    using guard = set.cell.value.lock();
    if (guard.value === 0) return [];
    return [guard.value, guard.value];
}
export function notify(set: Handle): void {}
export function retire(set: Handle): void {
    using guard = set.cell.value.lock();
    if (guard.value !== 0) throw new Error("retired before removal");
}`;

export function installExecutor(folder) {
    const compiler = join(folder, "node_modules/@tsonic/csharp");
    mkdirSync(compiler, { recursive: true });
    const lib = join(folder, "node_modules/runtime-support");
    mkdirSync(join(lib, "src"), { recursive: true });
    const runtime = {
        package: "runtime-support",
        failure: { module: "support:problem", factory: "make" },
        wait: { module: "support:table", open: "create", change: "edit", sleep: "park", wake: "notify", close: "retire" }
    };
    writeFileSync(join(compiler, "package.json"), JSON.stringify({
        name: "@tsonic/csharp", version: "0.3.0", dependencies: { "runtime-support": "1.0.0" },
        tsonic: { target: "csharp", runtime }
    }));
    writeFileSync(join(lib, "package.json"), JSON.stringify({ name: "runtime-support", version: "1.0.0" }));
    writeFileSync(join(lib, "tsonic.json"), JSON.stringify({ name: "support:", targets: ["csharp"] }));
    writeFileSync(join(lib, "src/problem.ts"), failure);
    writeFileSync(join(lib, "src/table.ts"), wait);
}
