/** [lld]
 * Owns: The bytes of a document in an entry of the store.
 * Excludes: When an entry applies, and the digest of its content.
 */

import { design } from "../design.js";
import { Json } from "../reader/json";
import { Inspected } from "../reader/loaded";

/** The table of a document: its words, then for each row the name, the text with the kind, and the number of rows in it. */
export function document(json: Json): uint8[] {
    design();
}

/** The content of an entry: the crate, the digest and the files of the document, then the document. */
export function entry(found: Inspected): uint8[] {
    design();
}

/**
 * The document in the content of an entry. Fails if the content is not whole. The identity and the folder of the package
 * come from the request.
 */
export function inspectedFrom(content: owned<uint8[]>, identity: string, base: string): Inspected {
    design();
}
