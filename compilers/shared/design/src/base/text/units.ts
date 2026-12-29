import { design } from "../../design.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
export class Extent implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly end: uint32;
    constructor(start: uint32, end: uint32) {
        design();
    }
}
export class Units {
    constructor(text: string) {
        design();
    }
    outside(offset: uint32): uint32 {
        design();
    }
    extent(start: uint32, end: uint32): Extent {
        design();
    }
}
export class Converted implements ImplicitlyCopyable {
    readonly offset: uint32 | null;
    readonly read: uint32;
    constructor(offset: uint32 | null, read: uint32) {
        design();
    }
}
export function toOutside(text: string, offset: uint32, utf16: boolean): Converted {
    design();
}
export function toInside(text: string, offset: uint32, utf16: boolean): Converted {
    design();
}
