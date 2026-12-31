/** [lld]
 * Owns: The sentence for each frontend finding, for all public clients and the command
 * Excludes: Rendering locations and terminal layout
 * Render equality-specific BOUND01 and partial-constructor CALL06 hints from the offending argument
 * and its declaration. Preserve source spans for both declarations or competing solutions. No
 * inference in rendering.
 */
import { design } from "../design.js";

export function sentenceOf(code: string): string {
    design();
}
