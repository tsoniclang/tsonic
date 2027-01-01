import { design } from "../../design.js";
import type { Routine } from "../tree/routine.js";
import { type Symbols } from "./types.js";
import type { Statement } from "../tree/statement.js";

// An assignment to a concrete borrowed field retains the proven cell carried by the input descriptor. Ordinary writes to the source replace only the payload.
/** [lld] Prefix numeric labels until they are clear of the reserved loop destinations. Add the method number to local function labels. Jumps and declarations use the same spelling so a nested label cannot shadow the outer one. */
function label(row: Routine, number: uint32): string {
    design();
}

export function extent(symbols: Symbols, slot: uint32): string {
    design();
}

/** [lld] Print one C# statement or compound header. A direct hook uses the current place. For a stored receiver in an aggregate being consumed, save that place once and transfer it into a single exclusive cell. Immediately vacate the place. Restore the changed receiver in finally before error collection and before any child end. The transfer and restoration run no release. Preserve scoped on a declared local. Children belong to control. */
/** [lld] A backing on a byref local names an evaluated loan descriptor. Only a backed owner creates a new Cell. A labelled C# loop transfer uses goto. The control writer places the named break destination after the loop and the continue destination before its advance or test. For a conditional temporary distinguish the initial empty declaration from assignment at the original evaluation site. When the temporary needs a backing cell, reserve only the descriptor. Allocate each new cell at the actual initialization. */
/** [lld] Omit an integer literal conversion only for an identical typed destination accepting the constant implicitly. Leave a selected conversion on an argument or arithmetic operand. */
/** [lld] Compose for headers from the same native declarations and stores used in blocks. An identity-preserving scalar update of an unprojected local may use a compound operator or unit advance. Spell the native iteration type for ordinary scalar foreach items. Preserve inferred representation or ref readonly where required. */
/** [lld] Return the assembled receiver on a successful bare return in a static constructor factory. */
/** [lld] A non-reference initialized by an explicit native construction can use var only when the actual construction names exactly its declared type. Preserve contextual typing for conversions, defaults and collections. Keep the three clauses of a long for header intact at their own breaks. Break an overlong simple statement before its right operand when the operand fits on one continuation. */
/** [lld] Pass the statement indentation and its actual lead to a call at the expression root. Count the optional else prefix of an if header in its width, retaining the original indentation of the two bodies. Use null indentation for a candidate compact block or a clause in a for header. */
/** [lld] A continue reads the final step label of its destination. Use native continue for a local header advance. */
export function statement(
    symbols: Symbols,
    row: Routine,
    value: Statement,
    indent: string | null,
    branchPrefix: string,
): string {
    design();
}
