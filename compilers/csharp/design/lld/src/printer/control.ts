import { design } from "../../design.js";
import type { Line, Statement, Try } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { Routine, Variable } from "../tree/routine.js";
import type { Operand } from "../tree/expression.js";
import type { Symbols } from "./types.js";

/** [lld] Inspect operand children recursively for source calls or failures. Literals and direct local reads need no separate mapping. */
function operandWorks(row: Routine, value: Operand): boolean {
    design();
}

/** [lld] Inspect both arms and the condition, arithmetic inputs and casts. A native helper, truncating conversion or potentially throwing expression needs a mapping. */
function works(row: Routine, value: uint32 | null): boolean {
    design();
}

/** [lld]
 * Whether a debugger or a stack trace can stop at the statement: a release, a raise, or a value, test or loop header with a call or possible failure.
 * A declaration without a value, a move, a constant, a label and a jump get no directive.
 */
function mapped(row: Routine, value: Statement): boolean {
    design();
}

/** [lld] Whether a path can stand in a `#line` directive, which has no escapes: no quote and no line separator. */
function directive(path: string): boolean {
    design();
}

/** [lld]
 * The normal writer passes an empty mapping root, even when a source
 * root is known. Neither place nor end writes a directive or source comment
 * in that state. Runtime fault sites are collected independently.
 */
class Mapping {
    readonly root: string;
    path: string | null;
    line: uint32;
    at: uint32;
    last: uint32;

    constructor(root: string) {
        design();
    }

    /** [lld] Put the site in force for the next printed line. Hide a language module, and a site that no directive can name after a comment with that site. */
    place(this: mut<Mapping>, lines: mut<string[]>, site: Line): void {
        design();
    }

    end(lines: mut<string[]>): void {
        design();
    }
}

/** [lld] Print the retained backing of one selected input. An implicit receiver reads this. */
function inputHome(symbols: Symbols, lines: mut<string[]>, input: Variable, indent: string, implicit: boolean): void {
    design();
}

/** [lld] Render native children of the requested block in insertion order. Use a work stack for arbitrary nesting. */
/** [lld] Elide only a final unannotated bare return at the outer end of a direct void method. */
/** [lld] Omit the declaration of a transparent ref alias identified during local naming. Do not start a source span for an omitted declaration. Recompute the alias map on entering any other routine. */
export function control(
    symbols: mut<Symbols>,
    lines: mut<string[]>,
    row: Routine,
    indent: string,
    tree: Tree | null,
): void {
    design();
}

/** [lld] Print each root action of an iterative release under its own pending.Advance case with a terminating break. */
export function actions(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine): void {
    design();
}

/** [lld] One native statement to print, or literal syntax already determined by its parent. */
class Piece {
    readonly indent: string;
    /** [lld] Literal text for a fragment, or the else prefix of a chained branch. */
    readonly text: string;
    readonly node: uint32 | null;
    /** [lld] The method containing this node. Literal pieces need no owner. */
    owner: uint32 | null;
    /** [lld] Append a trailing comment after all of this node’s children. Count continuation lines in the source mapping. */
    append: boolean;
    /** [lld] The source of a statement that stands inside the literal text, such as a short finally block. */
    site: Line | null;
    constructor(indent: string, text: string, node: uint32 | null) {
        design();
    }
}

/** [lld] Accept a single line containing at most 100 Unicode scalars, including indentation and keyword. Stop at a line break or the first scalar beyond the bound. The printer measures its proposed output independently of host source offsets. */
function fitsLine(line: string): boolean {
    design();
}

/** [lld] The method that a render begins with, and the tree that has the methods nested in it. */
class Origin {
    readonly row: borrow<Routine, row>;
    readonly tree: borrow<Tree | null, tree>;
    constructor(row: Routine, tree: Tree | null) {
        design();
    }
}

/** [lld] Emit a queued fragment with its optional source mapping. Join only its first line when attaching a trailing comment. */
function fragment(lines: mut<string[]>, map: mut<Mapping>, next: Piece): void {
    design();
}

/** [lld] Drain the printer stack for a whole method, one release action, or an embedded control structure. A closing block catches only Closed. Rethrow after its residual work. If that work fails, carry the replacing Fault on Closed to bypass source handlers. */
function render(
    symbols: mut<Symbols>,
    lines: mut<string[]>,
    map: mut<Mapping>,
    stack: mut<Piece[]>,
    from: Origin,
): void {
    design();
}

/** [lld] Chain only a single If with no statement notes, label or continuation in the alternative. Keep the child method on its own node and visit its operands, mapping and body normally. In every other case keep the braced alternative. */
function alternative(stack: mut<Piece[]>, row: Routine, indent: string, block: uint32): void {
    design();
}

/** [lld] Insert a requested continue destination immediately before a step and otherwise at the body end. */
/** [lld] Keep the final return of a factory because it delivers the assembled receiver. */
function pushNodes(stack: mut<Piece[]>, row: Routine, indent: string, block: uint32): void {
    design();
}

/** [lld] Print a nested signature and schedule its own block on the same printer stack. Keep the parent's variable names for captures. */
function localHeader(symbols: Symbols, row: Routine, indent: string): string {
    design();
}

/** [lld] One short protected action or a pair of actions with a rethrow can share a line. Return the block with braces, preserving the full statements. Nested control, labels, bindings and long text stay expanded. */
function simpleBlock(symbols: Symbols, row: Routine, index: uint32): string | null {
    design();
}

/** [lld] Render the projected initial close of an async producer as its CloseUnopened override. Use the same scoped block printer and field names. No body statements run. */
export function unopened(
    symbols: mut<Symbols>,
    lines: mut<string[]>,
    row: Routine,
    block: uint32,
    tree: Tree | null,
): void {
    design();
}

/** [lld] Capture a fault and place the selected handler outside catch. Preserve native try/finally around both when present. */
function delayedHandler(stack: mut<Piece[]>, symbols: Symbols, row: Routine, prefix: string, guard: Try): void {
    design();
}

/** [lld] Catch only MoveNext or awaited MoveNextAsync, yield Current outside catch and dispose outside that catch. Replay the selected continuation only after ordinary exhaustion or early exit. Set the ordinary completion selector only if the body block can fall through according to Routine.add. */
function caughtReader(stack: mut<Piece[]>, symbols: Symbols, row: Routine, prefix: string, guard: Try): void {
    design();
}

/** [lld] Place separate handlers after the same protected operation. Use a Closed catch for residual cancellation work and a Fault catch for the language failure. Emit neither for an empty transfer. */
function catches(stack: mut<Piece[]>, symbols: Symbols, row: Routine, prefix: string, guard: Try): void {
    design();
}
