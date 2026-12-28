import { Copyable } from "lang:capabilities";

// A program cannot name or construct this internal input.
export class FetchInput<T extends Copyable> {
    value: T | null;
    constructor() { this.value = null; }
    get(): T {
        const result = copy(this.value);
        if (result === null) throw new Error("ERR_INVALID_ARG_VALUE: Missing fetch input");
        return move(result);
    }
}
