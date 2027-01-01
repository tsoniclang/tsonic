import type { List } from "@platform/list";
import { move, type owned, type uint32 } from "@platform/core";

// A selected source union declares its arm and its single payload at the same site.
export class Authored {
    union: string | null;
    readonly line: uint32;
    readonly word: string;
    readonly declaration: boolean;
    readonly write: boolean;
    readonly item: boolean;
    constructor(line: uint32, word: owned<string>, declaration: boolean, write: boolean, item: boolean) {
        this.union = null;
        this.line = line;
        this.word = word;
        this.declaration = declaration;
        this.write = write;
        this.item = item;
    }
}

export class RustVariant {
    readonly owner: string;
    readonly name: string;
    readonly payload: string;

    constructor(owner: owned<string>, name: owned<string>, payload: owned<string>) {
        this.owner = owner;
        this.name = name;
        this.payload = payload;
    }
}

// The allocation harness forces process-lifetime values before measuring
// a call. Keep their names with the file rather than parsing generated Rust.
export class RustFile {
    readonly authored: List<Authored>;
    readonly path: string;
    text: string;
    readonly variants: List<RustVariant>;
    readonly statics: List<string>;

    constructor(
        path: owned<string>,
        text: owned<string>,
        variants: owned<List<RustVariant>>,
        statics: owned<List<string>>,
        authored: owned<List<Authored>>,
    ) {
        this.authored = move(authored);
        this.path = path;
        this.text = text;
        this.variants = move(variants);
        this.statics = move(statics);
    }
}
