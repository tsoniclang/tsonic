/** [lld] A BeforeCall declares storage with type_of of the protected expression. Print the same expression in the assignment and make no second binding for its operands. */
/** [lld] Emit ref[Self.origin_r] or the matching change origin on formals supplying a constructor field from a place. */
/** [lld] Print the ordinary native method header for a requirement followed by the Mojo ellipsis. Do not print a body for a trait requirement. */
import type { TypeParameter } from "../tree/type.js";
/** [lld] Print the constraint selected for the parameter as a type. Do not append an implicit destructor bound to a planned argument. */
/** [lld] Declarations, assignments and returns supply a destination type. Calls and discarded values require standalone expressions. */
/** [lld] Use one parameter list for a declaration. Print any varying types in order, then any required origins, then defaulted origins. A free routine has no struct origins. */
/** [lld] Plan only the locals and destructuring elements that will be named. An unused initializer still evaluates in order as a discard and occupies no word in the scope. */
/** [lld] The shared families are free of end obligations. Bind that fact as Deinitable alongside the native move or copy requirement so a list of elements has a destructor. */
import type { Run } from "../tree/run.js";
/** [lld] A requested blank precedes the leading comments of a surviving statement only after an earlier statement of that same block. */
/** [lld] Enter type parameters before value parameters, and keep the same bindings throughout the declaration. */
/** [lld] Render native lazy conjunctions of presence tests on the comparison results. Each Optional is observed without an implicit copy. */
/** [lld] The native type of a numeric declaration supplies the type of its literal. Omit a redundant construction only for that same type and a scalar literal with no other conversion. Inferred declarations, calls and operands without that context retain required widths and signs. */
import { design } from "../../design.js";
import { Id } from "@base/identity/id";
import { type mut, type uint32 } from "@platform/core";
import type { Binding } from "../tree/binding.js";
import { type Expression } from "../tree/expression.js";
import type { Method, StructForm, StructItem } from "../tree/item.js";
import { type Deprecation, Routine } from "../tree/routine.js";
import { Capturing } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { TypePrinter } from "./types.js";

/** [lld] Write the discard pattern _ for an unnamed iteration and declare no binding for it. Spell a one-arm guard with a single return or evaluated action on one line. This is the native guard syntax of HLD body readings 9, 10 and 14. Declarations, assignments, compound suites, alternate arms and multiline bodies use indented suites. Preserve every statement, binding and expression in order. Use identifier for both method declarations and member references, including reserved Mojo words. Compound assignment requires the same selected expression handle. Never combine independent references by matching names or binding numbers. */
export class Code {
    text: TypePrinter;

    constructor(tree: Tree) {
        design();
    }

    variables(this: mut<Code>, run: Run<TypeParameter> | null, form: StructForm | null): void {
        design();
    }
    declare(this: mut<Code>, binding: Id<Binding>): void {
        design();
    }
    name(this: mut<Code>, binding: Id<Binding>): void {
        design();
    }

    expression(this: mut<Code>, id: Id<Expression>, least: uint32): void {
        design();
    }

    routine(
        this: mut<Code>,
        routine: Routine,
        method: Method | null,
        nested: Capturing | null,
        trailing: Id<Binding> | Id<Method> | null,
    ): void {
        design();
    }

    structure(this: mut<Code>, item: StructItem): void {
        design();
    }

    notice(this: mut<Code>, note: Deprecation): void {
        design();
    }

    labels(this: mut<Code>, routine: Routine): void {
        design();
    }
}
