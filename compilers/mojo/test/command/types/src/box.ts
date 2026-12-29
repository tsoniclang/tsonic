import { Box as nativeBox, Key as nativeKey } from "./box.mojo";
import { Copy } from "lang:capabilities";
import { attr, native } from "lang:attributes";
attr(
    native({ binds: nativeBox, category: "owner", release: "platform", types: [{ takes: "any", storage: "stored" }] }),
    {
        constructor: native({ fails: false, thread: "any", requires: "nothing" }),
        push: [
            native({
                fails: false,
                thread: "any",
                requires: "nothing",
                receiver: { escapes: "no", writes: ["contents", "none"] },
            }),
            { item: native({ keeps: true }) },
        ],
        read: native({ fails: false, thread: "any", requires: "nothing", receiver: { escapes: "result" } }),
        echo: [
            native({ fails: false, thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
            { x: native({ keeps: false, escapes: "result" }) },
        ],
    },
);
export declare class Box<T> {
    private items: T[];
    constructor();
    push(this: mut<Box<T>>, item: owned<T>): void;
    read(): borrow<T, this>;
    echo<U>(x: owned<U>): origins<U, x>;
}

attr(native({ binds: nativeKey, category: "handle", identity: true }), {
    constructor: native({ fails: false, thread: "any", requires: "nothing" }),
});
export declare class Key implements Copy {
    constructor(id: int32);
}
