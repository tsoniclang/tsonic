// Shared declarations for every target. Native code lives with the adapters.
export const boundary = {
    instance: "app",
    module: "boundary",
    logical: "boundary.ts",
    path: "src/boundary.ts",
    text: `import { attr, native } from "lang:attributes";
import { finish } from "lang:classes";
import { Copy } from "lang:capabilities";
import { Sequence } from "lang:sequences";
export class Tx {
    id: int32;
    constructor(n: int32) { this.id = n; }
    @finish end(this: owned<Tx>): void { reset(this); record(this.id); }
}
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }), { tx: native({ escapes: "no", writes: ["contents", "none"] }) });
export declare function reset(tx: mut<Tx>): void;
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }), { n: native({ escapes: "no" }) });
export declare function record(n: int32): void;
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }));
export declare function drain(): int32;
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }));
export declare function notes(): int32[];
attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }));
export declare function failClose(): void;
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }), { n: native({ escapes: "no", requires: "minimum" }) });
export declare function abs(n: int32): int32;
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }), { flag: native({ escapes: "no" }) });
export declare function abs(flag: boolean): boolean;
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { f: native({ escapes: "no", calls: ["during"], accepts: "passes" }) });
export declare function apply(f: () => int32): int32;
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }), { f: native({ escapes: "no", keeps: true, calls: ["later"], accepts: "native" }) });
export declare function keep(f: owned<() => int32>): void;
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }));
export declare function callKept(): int32;
attr(native({ category: "handle", identity: true }), { constructor: [native({ fails: false, reenters: false, thread: "any", requires: "nothing" }), { n: native({ escapes: "no", requires: "minimum" }) }], value: native({ fails: false, reenters: false, thread: "any", requires: "nothing", receiver: { escapes: "no" } }) });
export declare class B implements Copy {
    constructor(n: int32);
    value(): int32;
}
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }), { items: native({ escapes: "no" }) });
export declare function started(items: owned<Sequence<int32>>): Sequence<int32>;
`,
};
