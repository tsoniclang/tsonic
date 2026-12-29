import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The test application has no imports from the command's private dependency.
// The runtime uses unrelated names. The address provider is a private wrapper import.
const failure = `
export class Missing implements Copy {}
export class Taken implements Copy {}
export class Detail implements Copy {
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
export class Registry implements Copy {}
export function registry(): Registry { return new Registry(); }
export function dispatch(error: owned<Error>, task: boolean): void { throw move(error); }`;

const broker = `
export class Port implements Copy {}
export class Handle implements Clone {
    readonly cell: Shared<Mutex<uint64>>;
    constructor() { this.cell = new Shared<Mutex<uint64>>(new Mutex<uint64>(0)); }
}
attr(native({runtime:"timer.start", thread:"program", requires:"nothing", fails:true,
    failslater:true, failsclose:true, reenters:false}));
export declare function pause(delay: uint32, referenced: boolean): Task<void>;
export function next(port: Port, writing: boolean, live: owned<() => boolean>): Task<void> { return pause(1, live()); }
export function create(): Handle { return new Handle(); }
export function park(ms: int32, ready: uint32): boolean { return false; }
export function notify(set: Handle): void {}
export function cancel(port: Port): void {}
export function idle(): int64 { return 0; }
export function retire(): void {}`;

function installAddress(compiler) {
    const folder = join(compiler, "node_modules/@tsonic/common");
    mkdirSync(join(folder, "src"), { recursive: true });
    writeFileSync(join(folder, "package.json"), JSON.stringify({ name: "@tsonic/common", version: "1.0.0" }));
    writeFileSync(join(folder, "tsonic.json"), JSON.stringify({ name: "common:", targets: ["csharp"] }));
    writeFileSync(
        join(folder, "src/address.ts"),
        `import { attr, native } from "lang:attributes";
import { Copy, Plain, ThreadBound } from "lang:capabilities";
attr(native({runtime:"pointer.Pointer", category:"handle", identity:true, types:[{takes:"any"}]}));
export declare class Location<T extends Plain> implements Copy, ThreadBound {}
`,
    );
}

export function installExecutor(folder) {
    const compiler = join(folder, "node_modules/@tsonic/csharp");
    mkdirSync(compiler, { recursive: true });
    installAddress(compiler);
    const lib = join(folder, "node_modules/runtime-support");
    mkdirSync(join(lib, "src"), { recursive: true });
    const runtime = {
        package: "runtime-support",
        events: { module: "support:events", eventOwner: "registry", offer: "dispatch" },
        failure: { module: "support:problem", factory: "make" },
        broker: {
            module: "support:table",
            readyWhile: "next",
            handle: "create",
            wake: "notify",
            wait: "park",
            cancel: "cancel",
            shutdown: "retire",
            idle: "idle",
        },
    };
    writeFileSync(
        join(compiler, "package.json"),
        JSON.stringify({
            name: "@tsonic/csharp",
            version: "0.3.0",
            dependencies: { "runtime-support": "1.0.0", "@tsonic/common": "1.0.0" },
            tsonic: { target: "csharp", runtime },
        }),
    );
    writeFileSync(join(lib, "package.json"), JSON.stringify({ name: "runtime-support", version: "1.0.0" }));
    writeFileSync(
        join(lib, "tsonic.json"),
        JSON.stringify({ name: "support:", autoImport: ["lang:all"], targets: ["csharp"] }),
    );
    writeFileSync(join(lib, "src/events.ts"), events);
    writeFileSync(join(lib, "src/problem.ts"), failure);
    writeFileSync(join(lib, "src/table.ts"), broker);
}

const endpointTypes = `import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { Socket } from "System.Net.Sockets";
attr(native({runtime:"io.standard", thread:"any", requires:"nothing", reenters:false, fails:true}));
export declare function standard(fd: int32): Endpoint;
type Resource = Socket | SafeFileHandle;
attr(native({runtime:"io.endpoint", category:"handle", identity:true}), {
    acquire: native({runtime:"io.acquire", thread:"any", requires:"nothing", reenters:false, fails:true, receiver:{}})
});
export declare class Endpoint implements Copy, Unsafe<Send>, Unsafe<Sync> {
    acquire(): Lease;
}
attr(native({runtime:"io.lease", category:"owner", release:"platform"}), {
    descriptor: native({runtime:"io.descriptor", thread:"any", requires:"nothing", reenters:false,
        fails:false, receiver:{escapes:"no"}})
});
export declare class Lease implements Unsafe<Send>, Unsafe<Sync> {
    descriptor(): int32;
}
attr(native({runtime:"io.adopt", thread:"any", requires:"nothing", reenters:false, fails:false}));
export declare function adopt(resource: owned<Resource>): Endpoint;
attr(native({runtime:"io.file", thread:"any", requires:"nothing", reenters:false, fails:true}));
export declare function file(lease: Lease): borrow<Resource, lease>;
attr(native({runtime:"io.close", thread:"any", requires:"nothing", reenters:false, fails:true}));
export declare function close(port: Endpoint): void;
`;

export function endpointApplication(cwd, invalid = false) {
    const lib = join(cwd, "node_modules/runtime-support/src");
    const text = invalid ? endpointTypes.replace("borrow<Resource,", "borrow<Socket,") : endpointTypes;
    writeFileSync(
        join(cwd, "package.json"),
        JSON.stringify({ private: true, dependencies: { "runtime-support": "1.0.0" } }),
    );
    writeFileSync(join(lib, "io.ts"), text);
    writeFileSync(
        join(lib, "table.ts"),
        broker.replace("export class Port implements Copy {}", 'import { Endpoint as Port } from "./io";'),
    );
}
