// The part of `node:process` that the command uses.
declare function words(): string[];
declare function folder(): string;
declare function put(error: boolean, text: string): void;
declare function end(code: int32): never;

export class WriteStream {
    private readonly error: boolean;

    constructor(error: boolean) { this.error = error; }

    write(text: string): void { put(this.error, text); }
}

export function argv(): string[] { return words(); }
export function cwd(): string { return folder(); }
export function exit(code: int32): never { end(code); }
export function stderr(): WriteStream { return new WriteStream(true); }
export function stdout(): WriteStream { return new WriteStream(false); }
