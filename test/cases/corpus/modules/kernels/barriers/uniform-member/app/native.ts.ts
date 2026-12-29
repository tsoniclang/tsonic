import { attr, native } from "lang:attributes";
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }), { f: native({ escapes: "no", accepts: "kernel", calls: ["during", "repeated"] }) });
export declare function each(f: (i: At) => void): void; attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing", device: true, deviceRole: "barrier" }));
export declare function sync(): void; attr(native({ category: "value", device: true }), { group: native({ deviceRole: "uniform" }) });
export declare class At implements ImplicitlyCopyable { readonly group: uint32; }