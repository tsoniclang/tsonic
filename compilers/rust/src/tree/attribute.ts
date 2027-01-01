import type { owned, ImplicitlyCopyable, uint32 } from "@platform/core";

// A Rust item attribute. The printer quotes text and never treats an
// attribute argument as a fragment of Rust source.
export class Mark implements ImplicitlyCopyable {
    readonly name: string;
    readonly text: string;
    readonly bytes: uint32;
    readonly field: uint32 | null;

    constructor(name: owned<string>, text: owned<string>, bytes: uint32, field: uint32 | null) {
        this.name = name;
        this.text = text;
        this.bytes = bytes;
        this.field = field;
    }
}
