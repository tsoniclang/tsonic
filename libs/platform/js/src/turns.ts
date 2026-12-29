import { Unsafe } from "lang:unsafe";
import { attr, native } from "lang:attributes";
import { Copy, Send } from "lang:capabilities";
import {
    Bell as HostBell,
    arm as hostArm,
    ring as hostRing,
    watch as hostWatch,
    sleep as hostSleep,
    timeNow as hostTime,
    unfinished as hostUnfinished,
    changed as hostChanged,
} from "./native/loop.js";

attr(native({ binds: HostBell, category: "handle", identity: true }));
export declare class Bell implements Copy, Unsafe<Send> {}

attr(native({ binds: hostArm, thread: "any", executor: "caller", requires: "nothing", fails: false, reenters: false }));
export declare function arm(): Bell;
attr(native({ binds: hostRing, thread: "any", requires: "nothing", fails: false, reenters: false }));
export declare function ring(bell: Bell): void;
attr(
    native({
        binds: hostChanged,
        thread: "any",
        executor: "caller",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function changed(): boolean;
attr(
    native({ binds: hostWatch, thread: "any", executor: "caller", requires: "nothing", fails: true, reenters: false }),
    {
        turn: native({ keeps: true, calls: ["later", "repeated"], accepts: "native" }),
    },
);
export declare function watch(turn: owned<(idle: boolean) => boolean>): void;
attr(
    native({ binds: hostSleep, thread: "any", executor: "caller", requires: "nothing", fails: true, reenters: false }),
);
export declare function sleep(delay: int32, referenced: boolean): void;
attr(native({ binds: hostTime, thread: "any", requires: "nothing", fails: false, reenters: false }));
export declare function timeNow(): int64;
attr(native({ binds: hostUnfinished, thread: "any", requires: "nothing", fails: false, reenters: false }));
export declare function unfinished(): void;
