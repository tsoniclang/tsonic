import type { List } from "@platform/list";
import { move, type owned } from "@platform/core";

// The native test client selects and observes a variant by its payload type.
export class RustVariant {
    readonly owner: string;
    readonly name: string;
    readonly payload: string;

    constructor(owner: string, name: string, payload: string) {
        this.owner = owner;
        this.name = name;
        this.payload = payload;
    }
}

// The allocation harness forces process-lifetime values before measuring
// a call. Keep their names with the file rather than parsing generated Rust.
export class RustFile {
    readonly path: string;
    readonly text: string;
    readonly variants: List<RustVariant>;
    readonly statics: List<string>;

    constructor(path: string, text: string, variants: owned<List<RustVariant>>, statics: owned<List<string>>) {
        this.path = path;
        this.text = text;
        this.variants = move(variants);
        this.statics = move(statics);
    }
}
