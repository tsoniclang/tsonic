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

const events = `
export class Registry implements ImplicitlyCopyable {}
export function registry(): Registry { return new Registry(); }
export function dispatch(error: owned<Error>, task: boolean): void { throw move(error); }`;

const broker = `
export class Port implements ImplicitlyCopyable {}
export class Handle implements Copyable {
    readonly cell: Shared<Mutex<uint64>>;
    constructor() { this.cell = new Shared<Mutex<uint64>>(new Mutex<uint64>(0)); }
}
export declare function pause(delay: uint32, referenced: boolean): Task<void>;
export function next(port: Port, writing: boolean, live: owned<() => boolean>): Task<void> { return pause(1, live()); }
export function create(): Handle { return new Handle(); }
export function park(ms: int32, ready: uint32): boolean { return false; }
export function notify(set: Handle): void {}
export function cancel(port: Port): void {}
export function idle(): int64 { return 0; }
export function retire(): void {}`;

export function installExecutor(folder) {
    const compiler = join(folder, "node_modules/@tsonic/csharp");
    mkdirSync(compiler, { recursive: true });
    const lib = join(folder, "node_modules/runtime-support");
    mkdirSync(join(lib, "src"), { recursive: true });
    const runtime = {
        package: "runtime-support",
        events: { module: "support:events", eventOwner: "registry", offer: "dispatch" },
        failure: { module: "support:problem", factory: "make" },
        broker: { module: "support:table", readyWhile: "next", handle: "create", wake: "notify", wait: "park", cancel: "cancel", shutdown: "retire", idle: "idle" }
    };
    writeFileSync(join(compiler, "package.json"), JSON.stringify({
        name: "@tsonic/csharp", version: "0.3.0", dependencies: { "runtime-support": "1.0.0" },
        tsonic: { target: "csharp", runtime }
    }));
    writeFileSync(join(lib, "package.json"), JSON.stringify({ name: "runtime-support", version: "1.0.0" }));
    writeFileSync(join(lib, "tsonic.json"), JSON.stringify({ name: "support:", autoImport: ["lang:all"], targets: ["csharp"] }));
    writeFileSync(join(lib, "src/events.ts"), events);
    writeFileSync(join(lib, "src/problem.ts"), failure);
    writeFileSync(join(lib, "src/table.ts"), broker);
    writeFileSync(join(lib,"src/table.rules.json"),JSON.stringify({
        pause:{ runtime:"timer.start", thread:"program", requires:"nothing", fails:true, failslater:true,
            failsclose:true, reenters:false, inputs:[{},{}] }
    }));
}

const local = { thread: "program", requires: "nothing", reenters: false, fails: true };

const endpointTypes = `import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { Socket } from "System.Net.Sockets";
export declare function standard(fd: int32): Endpoint;
type Resource = Socket | SafeFileHandle;
export declare class Endpoint implements ImplicitlyCopyable {
    acquire(): Lease;
}
export declare class Lease {
    descriptor(): int32;
}
export declare function adopt(resource: owned<Resource>): Endpoint;
export declare function file(lease: Lease): borrow<Resource, lease>;
export declare function close(port: Endpoint): void;
`;

const endpointRules = {
    Endpoint: {runtime: "io.endpoint", category: "handle", identity: true, sendable: true, shareable: true},
    adopt: {...local, runtime: "io.adopt", fails: false, thread: "any", inputs: [{}]},
    "Endpoint.acquire": {...local, runtime: "io.acquire", thread: "any", receiver: {}, inputs: []},
    Lease: {runtime: "io.lease", category: "owner", release: "platform", sendable: true, shareable: true},
    file: {...local, runtime: "io.file", thread: "any", inputs: [{escapes: "result"}]},
    "Lease.descriptor": {...local, runtime: "io.descriptor", fails: false, thread: "any", receiver: {escapes: "no"}, inputs: []},
    standard: {...local, runtime: "io.standard", thread: "any", inputs: [{}]},
    close: {...local, runtime: "io.close", thread: "any", inputs: [{}]}
};

export function endpointApplication(cwd, invalid = false) {
    const lib = join(cwd, "node_modules/runtime-support/src");
    const text = invalid ? endpointTypes.replace("borrow<Resource,", "borrow<Socket,") : endpointTypes;
    writeFileSync(join(cwd, "package.json"), JSON.stringify({private:true, dependencies:{"runtime-support":"1.0.0"}}));
    writeFileSync(join(lib, "io.ts"), text);
    writeFileSync(join(lib, "io.rules.json"), JSON.stringify(endpointRules));
    writeFileSync(join(lib, "table.ts"), broker.replace("export class Port implements ImplicitlyCopyable {}",
        'import { Endpoint as Port } from "./io";'));
}
