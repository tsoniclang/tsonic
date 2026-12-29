import { attr, native } from "lang:attributes";
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }), { f: native({ escapes: "no", accepts: "kernel", calls: ["during", "repeated"] }) });
export declare function each(f: (i: uint32) => void): void; attr(native({ category: "handle", device: true }));
export declare class Memory implements ImplicitlyCopyable {} attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing", device: true, deviceRole: "read" }), { m: native({ escapes: "no" }) });
export declare function read(m: Memory): void; attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing", device: true, deviceRole: "write" }), { m: native({ escapes: "no" }) });
export declare function write(m: Memory): void; attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing", device: true, deviceRole: "cells" }), { m: native({ escapes: "no" }) });
export declare function cells(m: Memory): void; attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing", device: true, deviceRole: "has" }));
export declare function supports(name: string): boolean;