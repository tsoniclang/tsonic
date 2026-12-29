import { Allocation as nativeAllocation } from "./native/allocation.mojo";
import { attr, native } from "lang:attributes";
import { Copy, Send, Sync } from "lang:capabilities";
import { Unsafe } from "lang:unsafe";

// A single allocation. Neither take nor release calls a user destructor.
// Return each owner to ets. Copies of this handle carry no second owner.
attr(
    native({
        binds: nativeAllocation,
        category: "handle",
        identity: true,
        types: [
            { takes: "any", storage: "stored" },
            { takes: "any", storage: "stored" },
        ],
    }),
    {
        constructor: [
            native({
                thread: "any",
                fails: true,
                reenters: false,
                requires: { text: "Arrange one take followed by one release. Keep both owners independently valid." },
            }),
            { header: native({ keeps: true, calls: [] }), value: native({ keeps: true, calls: [] }) },
        ],
        header: native({
            callsThroughResult: "none",
            thread: "any",
            receiver: { escapes: "result" },
            fails: false,
            reenters: false,
            requires: { text: "Keep the header live and unchanged throughout the loan." },
        }),
        value: native({
            callsThroughResult: "none",
            thread: "any",
            receiver: { escapes: "result" },
            fails: false,
            reenters: false,
            requires: { text: "Keep the initialized payload live and unchanged throughout the loan." },
        }),
        ptrEq: native({ thread: "any", requires: "nothing", fails: false, reenters: false }),
        take: native({
            callsThroughResult: "none",
            receiver: { escapes: "no" },
            thread: "any",
            fails: false,
            reenters: false,
            requires: { text: "Take the live payload exactly once after its last loan. Leave the header live." },
        }),
        release: native({
            callsThroughResult: "none",
            receiver: { escapes: "no" },
            thread: "any",
            fails: false,
            reenters: false,
            requires: { text: "After take and all other access, release the allocation once and recover its header." },
        }),
    },
);
export declare class Allocation<H, T>
    implements Copy, Unsafe<Send, Send<H>, Sync<H>, Send<T>, Sync<T>>, Unsafe<Sync, Send<H>, Sync<H>, Send<T>, Sync<T>>
{
    constructor(header: owned<H>, value: owned<T>);
    header(): borrow<H, this>;
    value(): borrow<T, this>;
    ptrEq(other: Allocation<H, T>): boolean;
    take(): origins<T, never>;
    release(): origins<H, never>;
}
