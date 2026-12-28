import { attr, native } from "lang:attributes";
import { Copy } from "lang:capabilities";

// Keep the allocator with its storage. Dispose ends the value before
// freeing the allocation, including when the value's end throws.
attr(native({ category: "handle", identity: true, types: [{ takes: "any" }] }), {
    constructor: [native({ thread: "any", requires: "nothing", fails: true, reenters: false }),
        { value: native({ keeps: true }) }],
    value: native({ thread: "any", fails: false, reenters: false,
        requires: { text: "Keep this allocation live and unchanged throughout the loan." } }),
    ptrEq: native({ thread: "any", requires: "nothing", fails: false, reenters: false }),
    dispose: native({ thread: "any", fails: true, reenters: true,
        requires: { text: "End this live allocation once after every loan and other access ends." } })
});
export declare class Allocation<T> implements Copy {
    constructor(value: owned<T>);
    value(): borrow<T, this>;
    ptrEq(other: Allocation<T>): boolean;
    dispose(): void;
}
