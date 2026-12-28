import {
    Fault as NativeFault,
    fault as nativeFault,
    message as nativeMessage,
    claim as nativeClaim,
    damaged as nativeDamaged,
    stack as nativeStack
} from "./native/diagnostics.rs";
import { attr, native } from "lang:attributes";

attr(native({ binds: NativeFault, category: "owner", release: "platform" }), {
    kind: native({ thread: "any", requires: "nothing", fails: false, reenters: false }),
    code: native({ thread: "any", requires: "nothing", fails: false, reenters: false }),
    name: native({ thread: "any", requires: "nothing", fails: false, reenters: false })
});
export declare class Fault {
    private constructor();
    kind(): uint32;
    code(): int32 | null;
    name(): string | null;
}

attr(native({ binds: nativeFault, thread: "any", requires: "nothing", fails: false, reenters: false }));
export declare function fault(error: Error): Fault | null;

attr(native({ binds: nativeMessage }));
export declare function message(error: Error): string;
attr(native({ binds: nativeClaim }));
export declare function claim(error: mut<Error>): boolean;
attr(native({ binds: nativeDamaged }));
export declare function damaged(message: string): never;
attr(native({ binds: nativeStack }));
export declare function stack(): string;
