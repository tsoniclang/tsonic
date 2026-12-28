// A private provider with different names and a different kind order from the distribution.
import { ImplicitlyCopyable } from "lang:capabilities";
export class Missing implements ImplicitlyCopyable {}
export class Busy implements ImplicitlyCopyable {}

export class Detail implements ImplicitlyCopyable {
    readonly kind: Missing | Busy;
    readonly nativeCode: int32 | string | null;

    constructor(kind: Missing | Busy, code: int32 | string | null) {
        this.kind = kind;
        this.nativeCode = code;
    }
}

export class Problem {
    readonly text: string;
    readonly place: string;
    offered: boolean;
    readonly detail: Detail | null;

    constructor(text: string, place: string, detail: Detail | null) {
        this.text = text;
        this.place = place;
        this.offered = false;
        this.detail = detail;
    }
}

export function problem(text: string, place: string, detail: Detail | null): Problem {
    return new Problem(text, place, detail);
}
