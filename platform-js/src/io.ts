import { attr, native } from "lang:attributes";
import { Copy, ThreadBound } from "lang:capabilities";
import { File as NativeFile, Endpoint as NativeEndpoint, Lease as NativeLease,
    adopt as takeFile, acquire as hold, file as heldFile, descriptor as numberOf,
    standard as stream, close as retire, read as receive, write as send } from "./native/io.js";

// Only the provider creates a handle. Endpoint identity includes the
// registration generation. A lease pins its file past endpoint closure.
attr(native({ binds: NativeFile, category: "owner", release: "platform" }));
export declare class File implements ThreadBound { private constructor(); }

attr(native({ binds: NativeEndpoint, category: "handle", identity: true }));
export declare class Endpoint implements Copy, ThreadBound { private constructor(); }

attr(native({ binds: NativeLease, category: "owner", release: "platform" }));
export declare class Lease implements ThreadBound { private constructor(); }

attr(native({ binds: takeFile, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function adopt(file: owned<File>): Endpoint;

attr(native({ binds: hold, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function acquire(port: Endpoint): Lease;

attr(native({ binds: heldFile, thread: "any", requires: "nothing", fails: true, reenters: false }),
    { lease: native({ escapes: "result" }) });
export declare function file(lease: Lease): borrow<File, lease>;

attr(native({ binds: numberOf, thread: "any", requires: "nothing", fails: false, reenters: false }),
    { lease: native({ escapes: "no" }) });
export declare function descriptor(lease: Lease): int32;

attr(native({ binds: stream, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function standard(fd: int32): Endpoint;

attr(native({ binds: retire, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function close(port: Endpoint): void;

attr(native({ binds: receive, thread: "any", requires: "nothing", fails: true, reenters: false }),
    { data: native({ escapes: "no" }) });
export declare function read(port: Endpoint, data: mut<Slice<uint8>>, position: int64 | null): uint32 | null;

attr(native({ binds: send, thread: "any", requires: "nothing", fails: true, reenters: false }),
    { data: native({ escapes: "no" }) });
export declare function write(port: Endpoint, data: Slice<uint8>, position: int64 | null): uint32 | null;
