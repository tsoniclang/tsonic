/** [lld]
 * Owns: The answers of cargo and rustdoc as one table, and the fields that are left out.
 * Validate the entire document first, including omitted fields. Reject duplicate decoded
 * keys and depth above 1000. Retain number spellings, member order, safety docs and filenames.
 * Excludes: What the other fields mean, and the bytes of an entry.
 */

import { design } from "../design.js";

/** A JSON document. Handle zero denotes an absent field. Other handles are one-based positions in the order of the text. */
export class Json {
    /** Every name and text of the document, once. */
    readonly words: string[];
    /** For each row the position of its name in `words`. */
    readonly names: uint32[];
    /** For each row the position of its text in `words`. */
    readonly texts: uint32[];
    /** For each row null, array, object, string, number or boolean as 0 to 5. */
    readonly forms: uint8[];
    /** For each row the position after the last row in it. */
    readonly ends: uint32[];
    readonly root: uint32;

    constructor(
        words: owned<string[]>,
        names: owned<uint32[]>,
        texts: owned<uint32[]>,
        forms: owned<uint8[]>,
        ends: owned<uint32[]>,
    ) {
        design();
    }

    /** The name of a field, empty for the root and for elements of a list. */
    key(id: uint32): string {
        design();
    }
    /** The text of a string, a number or a truth value. Empty for the others. */
    text(id: uint32): string {
        design();
    }
    /** One of null, array, object, string, number and boolean. */
    kind(id: uint32): string {
        design();
    }
    /** The first value in a list or an object. Zero if there is none. */
    first(id: uint32): uint32 {
        design();
    }
    /** The value after a child in the same list or object. Zero after the last one. */
    next(id: uint32, child: uint32): uint32 {
        design();
    }
    /** The field with a name. Zero if it is absent. */
    get(id: uint32, name: string): uint32 {
        design();
    }
    /** The text of a field. Empty if it is absent. */
    field(id: uint32, name: string): string {
        design();
    }
    /** All values directly in a list or an object, in the order of the text. */
    children(id: uint32): uint32[] {
        design();
    }
}

/** Read with the JSON library in source order. Omit unused item fields only for Rustdoc. */
export function jsonOf(source: string, rustdoc: boolean): Json {
    design();
}
