import { invalidRange, isUint32, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import type { ModuleKey } from "./project.js";
import { fits } from "./range.js";

export class Span implements ImplicitlyCopyable {
    readonly #key: ModuleKey;
    readonly #begin: uint32;
    readonly #limit: uint32;

    constructor(key: ModuleKey, start: uint32, end: uint32) {
        if (!isUint32(start) || !isUint32(end) || start > end) invalidRange("Invalid source span");
        this.#key = key;
        this.#begin = start;
        this.#limit = end;
    }

    key(): ModuleKey {
        return this.#key;
    }

    start(): uint32 {
        return this.#begin;
    }

    end(): uint32 {
        return this.#limit;
    }

    within(length: uint32): boolean {
        return fits(this.#begin, this.#limit - this.#begin, length);
    }
}
