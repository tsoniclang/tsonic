import type { List } from "@platform/list";
import type { Authored } from "../files.js";
import type { owned } from "@platform/core";
/** [lld]
 * Read the chosen spelling before updating its row. Reserve that same spelling for the module.
 * Resolve an authored local collision on a same-module item with self::. Measure call arguments separately from surrounding punctuation. Force match lists to break and leave empty lines unindented.
 * Measure each arm and each pair of alternatives as a unit. In expanded form delimit an expression arm with braces and line up the middle and closing braces of the pair. Flat form needs no artificial block.
 * Order complete use paths and group members by Rust identifier order, comparing runs of digits by value. Pack wrapped imports up to 100 columns including their commas. Advance the source line map by the actual number of lines. Measure imports and groups in UTF-16 columns using platform text on all hosts, keeping native offsets for slicing.
 * Keep the alias paths actually referenced by this draft for declaration demand before final import resolution.
 * An operator chain uses the ordinary measured group. A null break on a delimiter only adjusts the continuation depth. Break before the operator, which stays with its following operand.
 * Owns: Typed path positions and one import decision per spelling in a file.
 * Resolve every path once for printing. Measure a group against the resulting pieces. Keep the expanded form at the marked delimiters only. Record final one-based lines at the authored positions of both streams during rendering.
 * Use distinct boundary variants for opening, separating, closing, tracking a source position and indenting a continuation.
 * Fall back to a free emitted item name before qualifying it with a parent. Never qualify a discarded local alias.
 * Use the nearest enclosing module to distinguish a runtime function from a shadowing local, just as for a generated function.
 * Excludes: Resolving calls, reading completed output or renaming declarations.
 * Identify an item below the deepest selected file scope. Collect names from both streams before choosing spellings. Repetition of
 * one path is harmless. A visible binding prevents a short reference. Resolve the import from the consumer and declaration first.
 * Reserve explicit aliases before derived spellings. For equal peers use the
 * nearest distinguishing parent. Leave an unresolvable conflict qualified. Omit local imports.
 * Use a known module boundary for crate members. Group imports sharing a
 * parent path in version order. Wrap long groups and account for every
 * output line before locating declarations.
 */

import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";

export interface ImportNames {
    scope(prefix: string): boolean;
    preferred(prefix: string, path: string): string | null;
    distinguish(path: string, parent: string, name: string): string;
}

export class Parts {
    applications: List<string>;
    constructor() {
        design();
    }

    /** [lld] Keep one space before the operator in a short expression and indent it in a long one. */
    infix(this: mut<Parts>, operator: string): void {
        design();
    }
    /** [lld] Start an optional sequence at a delimiter. Remember its native nesting and the space appropriate to an inline group. */
    begin(this: mut<Parts>, depth: uint32, flat: string | null): uint32 {
        design();
    }
    /** [lld] Require separate lines for the arms of a match. */
    arms(this: mut<Parts>, depth: uint32): uint32 {
        design();
    }
    /** [lld] Fit a call to the available line and keep its argument list within sixty columns. */
    call(this: mut<Parts>, depth: uint32): uint32 {
        design();
    }
    /** [lld] An expression arm is preceded by a space, or opens a block when expanded. */
    arm(this: mut<Parts>, depth: uint32): uint32 {
        design();
    }
    /** [lld] A short arm has a comma and an expanded arm closes its block. */
    endArm(this: mut<Parts>, first: uint32): void {
        design();
    }
    /** [lld] Start the pair of alternatives with one measured width. */
    alternatives(this: mut<Parts>, depth: uint32): uint32 {
        design();
    }
    /** [lld] Align the middle delimiter with the two enclosing braces when expanded. */
    otherwise(this: mut<Parts>): void {
        design();
    }
    /** [lld] The comma separating two members stays at the end of the previous member on a long line. */
    separator(this: mut<Parts>): void {
        design();
    }
    /** [lld] Supply the final separator and the inline and expanded closing forms at the end of a group. */
    end(this: mut<Parts>, first: uint32, flat: string, broken: string | null): void {
        design();
    }
    /** [lld] Locate the next authored name in this module after optional line breaks. */
    mark(this: mut<Parts>, site: owned<Authored>): void {
        design();
    }
    /** [lld] Retain any continuation indentation after an explicit newline. */
    continuation(this: mut<Parts>): void {
        design();
    }
    text(this: mut<Parts>, part: string): void {
        design();
    }

    path(this: mut<Parts>, path: string): void {
        design();
    }

    /** [lld] Reserve a local spelling, including against unqualified references to this module. */
    shadow(this: mut<Parts>, name: string): void {
        design();
    }

    bind(this: mut<Parts>, name: string): void {
        design();
    }

    /** [lld] Reserve an insertion for a parameter whose use is known only after printing its body. */
    slot(this: mut<Parts>): uint32 {
        design();
    }

    fill(this: mut<Parts>, index: uint32, text: owned<string>): void {
        design();
    }

    /** [lld] A standalone fragment retains the original qualified paths. */
    full(this: mut<Parts>): string {
        design();
    }

    /** [lld] Put use lines after the header. Render both streams with the same choices. */
    render(
        this: mut<Parts>,
        prefix: string,
        header: string,
        definitions: owned<Parts | null>,
        scopes: ImportNames,
    ): Rendered {
        design();
    }
}

export class Rendered {
    readonly text: string;
    authored: List<Authored>;

    constructor(text: owned<string>, authored: owned<List<Authored>>) {
        design();
    }
}
