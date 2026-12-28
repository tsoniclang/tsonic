import { Fault as HostFault, fault as readFault, claim as HostClaim, damaged as HostDamaged, stack as HostStack } from "./native/diagnostics.js";
import { attr, native } from "lang:attributes";

attr(native({ binds: HostFault, category: "owner", release: "platform" }), {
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

attr(native({ binds: readFault, thread: "any", requires: "nothing", fails: false, reenters: false }));
export declare function fault(error: Error): Fault | null;

attr(native({ binds: HostClaim, thread: "any", requires: "nothing", fails: false, reenters: false }));
export declare function claim(error: mut<Error>): boolean;
attr(native({ binds: HostDamaged, thread: "any", requires: "nothing", fails: false, reenters: false }));
export declare function damaged(message: string): never;
attr(native({ binds: HostStack, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function stack(): string;
