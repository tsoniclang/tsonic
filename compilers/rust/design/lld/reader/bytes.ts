/** [lld]
 * Owns: Inspection of selected native packages for bytes.
 * Excludes: Visiting executable bodies.
 */

import { attr, native } from "lang:attributes";

import type { InputBytes } from "@platform/input";

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    content: native({ keeps: true }),
});
export declare function input(content: owned<uint8[]>): InputBytes;
