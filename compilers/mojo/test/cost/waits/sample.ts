import { attr, native } from "lang:attributes";
import { Sample as NativeSample, unknown as input } from "./clock_turn.mojo";
import { Periodic as NativePeriodic } from "./hand.mojo";
import { tick } from "./clock";

attr(native({ binds: input, fails: false, thread: "program", requires: "nothing" }));
export declare function given(count: int32): int32;

attr(native({ binds: NativeSample, category: "owner", release: "platform" }), {
    constructor: native({ fails: false, thread: "program", requires: "nothing" }),
    begin: native({ receiver: { escapes: "no" }, fails: false, thread: "program", requires: "nothing" }),
    finish: native({ receiver: { escapes: "no" }, fails: true, thread: "program", requires: "nothing" }),
    show: [
        native({ receiver: { escapes: "no" }, fails: false, thread: "program", requires: "nothing" }),
        { name: native({ escapes: "no" }) },
    ],
});
export declare class Sample {
    constructor();
    begin(this: mut<Sample>): void;
    finish(this: mut<Sample>, result: int64, expected: int64, turns: int32): void;
    show(name: string): void;
}

attr(native({ binds: NativePeriodic, category: "owner", release: "platform" }), {
    constructor: native({ fails: false, thread: "program", requires: "nothing" }),
    advance: native({ receiver: { escapes: "no" }, fails: false, thread: "program", requires: "nothing" }),
    result: native({ receiver: { escapes: "no" }, fails: false, thread: "program", requires: "nothing" }),
});
declare class Periodic {
    constructor(count: int32, producer: boolean);
    advance(this: mut<Periodic>): boolean;
    result(): int64;
}

export async function periodic(count: owned<int32>, producer: owned<boolean>): Task<int64> {
    let cursor = new Periodic(count, producer);
    while (cursor.advance()) {
        await tick();
    }
    return cursor.result();
}
