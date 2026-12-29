import { attr, native } from "lang:attributes";
import { Command } from "std::process";
import { prepare as prepareSpawn } from "./native/native.rs";
import { Previous, install as nativeInstall, restore as nativeRestore } from "./native/lib.rs";
export { Previous };

// The signal registry serializes changes to each slot and retains both pipe ends.
// Neither sigaction nor the atomic write descriptor belongs to the installing thread.
attr(native({ binds: nativeInstall, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function install(n: int32, fd: int32): Previous;

attr(native({ binds: nativeRestore, thread: "any", requires: "nothing", fails: true, reenters: false }), {
    old: native({ escapes: "no" }),
});
export declare function restore(n: int32, old: Previous): void;

attr(
    native({
        binds: prepareSpawn,
        thread: "any",
        fails: false,
        reenters: false,
        requires: {
            text: "Spawn the command once. Pass -1 or hold the exclusive close-on-exec duplicate above 3 open through spawn.",
        },
    }),
    { command: native({ escapes: "no", writes: ["contents", "none"] }) },
);
export declare function prepare(command: mut<Command>, source: int32, detached: boolean): void;
