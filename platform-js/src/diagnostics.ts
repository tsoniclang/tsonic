import { attr, native } from "lang:attributes";

attr(native({ category: "owner", release: "platform" }), {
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

attr(native({ thread: "any", requires: "nothing", fails: false, reenters: false }));
export declare function fault(error: Error): Fault | null;

export declare function message(error: Error): string;
export declare function claim(error: mut<Error>): boolean;
export declare function damaged(message: string): never;
export declare function stack(): string;
