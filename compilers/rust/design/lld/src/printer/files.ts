/** [lld]
 * An authored type, field or value has a declaration record at its final spelling and line. Generated declarations have no such record.
 * Owns: A generated file.
 * Excludes: Reading verification instructions or deciding program behavior.
 */
import type { List } from "@platform/list";
import type { owned, uint32 } from "@platform/core";
import { design } from "../../design.js";

export class RustVariant {
    readonly owner: string;
    readonly name: string;
    readonly payload: string;

    constructor(owner: owned<string>, name: owned<string>, payload: owned<string>) {
        design();
    }
}

/** [lld] A source declaration or write on the indicated one-based native line. */
export class Authored {
    /** [lld] A union arm records its owning declaration. The single field of this arm occupies slot zero. */
    union: string | null;
    readonly line: uint32;
    readonly word: string;
    readonly declaration: boolean;
    readonly write: boolean;
    readonly item: boolean;
    constructor(line: uint32, word: owned<string>, declaration: boolean, write: boolean, item: boolean) {
        design();
    }
}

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
        design();
    }
}
