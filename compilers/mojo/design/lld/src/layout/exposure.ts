/** [lld] A nonescaping expression temporary that carries the receiver to its call still has the open input type. Preserve concrete forms for stored loans, captures, suspended values and named aliases. */
/** [lld] Where a read of the formal parameter returns a whole stored union, ReadOf represents its address. Suppress dependence at the result, its internal saves and the returned expression sites alone. An unrelated use, named local, input, capture or frame can still require a concrete view. */
import type { PairIndex } from "@base/identity/pair-index";
/** [lld] A demanded generic body contributes the marks for its own parameters. Collect shared value uses in the body that consumes them. An arrow must pass shared's independence test before its enclosing body can name one concrete function for all applications. Apply this to the function value even if its result type has no variable. A selected method on a bare parameter with no written callee or requirement needs its concrete receiver. The same method on a written generic application keeps its arguments. Take exact positions from StepInputs for ends that require the concrete type. A step passed as a function parameter needs no concrete type mark. A constructor that transfers values keeps its parameters. Supply the shared dependence solver with the positions that require a native form and separately with those that require an exact type. Both requirements follow the same calls through receiver and method arguments. A caller that forwards a type to a concrete step needs that exact type too. Within each shared routine group collect the reachable direct calls that can fail by expression position, except calls that pass the typed step and its error. Where a sibling has no failure edge at that call, preserve the exact arguments of its callee through the same dependence solver. A different call in that body may still fail. */
import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { StepInputs } from "./step-input.js";
import type { Dependence } from "@program/targets/parameters/dependence";
import type { TypeId } from "@types/rows/type-rows";
import type { mut, uint32 } from "@platform/core";
import type { Generics } from "./generic.js";
import type { Layout } from "./layout.js";

/** [lld] Read open source forms beside the selected operations. Use local Needs builders and publish the propagated exact positions in the native index. */
export function dependence(
    program: Program,
    layout: Layout,
    generics: Generics,
    inputs: StepInputs,
    exact: mut<PairIndex>,
): Dependence {
    design();
}

/** [lld] The class of a generic method, when it has one. */
export function genericOwner(program: Program, body: uint32): TypeId | null {
    design();
}
