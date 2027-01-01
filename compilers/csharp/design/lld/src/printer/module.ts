import type { Notes } from "../tree/item.js";
import { design } from "../../design.js";
import type { Struct } from "../tree/item.js";
import { Symbols } from "./types.js";
import type { Routine } from "../tree/routine.js";
import type { Tree } from "../tree/tree.js";

/** [lld] Render each constrained interface once. Declare implementing instance methods public on the internal struct. Forward exact readonly static members explicitly without materializing an interface value. */
export function programScope(runtime: boolean): string {
    design();
}

export class Part {
    members: string[];
    readonly header: string;
    readonly path: string;
    readonly owner: string;
    lines: string[];
    constructor(path: string, owner: string, header: string) {
        design();
    }
    text(): string {
        design();
    }
}

/** [lld] Emit a capture environment as an internal nested partial struct of CompilerServices so methods on receiver structs can construct it. For ReadyTask return a Job with the completed CLR task, including a stored Fault and the result release policy. */
/** [lld] Resolve the binding type and its static tags together under the file reservations. Group instance methods by receiver and emit one complete struct in its defining namespace. Use a file class for free members only. Resolve and sort imports for the file and correct the mapping root by folder depth. Keep shared helpers in CompilerServices. There is no site table. */
/** [lld] Add an implicit receiver return at the end of a factory only if the body can fall through. */
/** [lld] Attach instance bodies by their declaring type, including a body demanded first on a later closed application. */
/** [lld] A closed storage declaration is emitted once in the argument module even when another application owns the generic declaration. */
export function printModule(symbols: mut<Symbols>, tree: Tree, types: Struct[]): Part[] {
    design();
}

/** [lld] Write a local async function when no explicit activation is required. Capture a nullable execution. Pass the returned CLR task first, the execution second and the release policy last so the body starts before the execution is read. Do not allocate the execution at entry. */
function localTask(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine, tree: Tree): void {
    design();
}

/** [lld] Resolve the receiver through the same file binding as its declaration. Establish explicit receiver storage and allocate the cells of owned fields once before the first initializer. A borrowed field receives its source cell when installed. */
function constructorStorage(
    symbols: Symbols,
    lines: mut<string[]>,
    row: Routine,
    receiver: uint32,
    type: string,
): void {
    design();
}

/** [lld] Mark only an existing first loan argument as an extension receiver. Keep the descriptor by value, never box the underlying struct. */
/** [lld] Print a module routine and give its control printer access to nested lexical routines. Direct closures already use their environment fields. No local managed reference may be captured by another local function. */
function method(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine, tree: Tree): void {
    design();
}

/** [lld] Print module support and release methods using the same native control printer. For a widened worker dispatch emit the overload without the executor from the same table, including only arms that require no executor. Use the same native delegate call for both overloads of an argumentless job. */
function helpers(symbols: mut<Symbols>, parts: mut<Part[]>, initial: uint32, tree: Tree): void {
    design();
}

/** [lld] Pass the indented signature and complete suffix to parameterList. Keep each attribute, type and comment attached to its input. */
function methodHeader(head: string, inputs: string[], tail: string): string {
    design();
}

/** [lld] Print one input with its own leading and trailing comments. Leave the separator after the closing line comment. */
function parameter(argument: string, note: Notes | null): string {
    design();
}
