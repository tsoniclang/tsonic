import { attr, native } from "lang:attributes";
// The part of `node:process` that the command uses.
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }));
declare function words(): string[];
attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }));
declare function folder(): string;
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }));
declare function put(error: boolean, text: string): void;
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing", ends: false }));
declare function end(code: int32): never;

export class WriteStream {
    private readonly error: boolean;

    constructor(error: boolean) {
        this.error = error;
    }

    write(text: string): void {
        put(this.error, text);
    }
}

export function argv(): string[] {
    return words();
}
export function cwd(): string {
    return folder();
}
export function exit(code: int32): never {
    end(code);
}
export function stderr(): WriteStream {
    return new WriteStream(true);
}
export function stdout(): WriteStream {
    return new WriteStream(false);
}
