import { attr, native } from "lang:attributes";
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }), { f: native({ escapes: "no", accepts: "kernel", calls: ["during", "repeated"] }) });
export declare function each(f: (i: uint32) => void): void; attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing", device: true, deviceRole: "has" }));
export declare function supports(name: string): boolean; attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing", device: true, deviceFeature: "wide" }));
export declare function wide(n: uint32): void;