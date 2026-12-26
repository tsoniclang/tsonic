import type { ImplicitlyCopyable, uint32 } from "@platform/core";

// A Rust item attribute. The printer quotes text and never treats an
// attribute argument as a fragment of Rust source.
export class Mark implements ImplicitlyCopyable {
    readonly kind: string;
    readonly text: string;
    readonly bytes: uint32;
    readonly field: uint32 | null;

    constructor(kind: string, text: string, bytes: uint32, field: uint32 | null) {
        this.kind = kind;
        this.text = text;
        this.bytes = bytes;
        this.field = field;
    }
}
