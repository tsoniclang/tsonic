import { design } from "../../design.js";
import { MachineUnit, type View, type OptionalElement } from "../tree/expression.js";
import { type Symbols } from "./types.js";
import type { Routine } from "../tree/routine.js";
import type { Type } from "../tree/type.js";
import {
    type Expression,
    type ArmTest,
    Invoke,
    type Operand,
    Reference,
    type Binary,
    type Cast,
    type Conditional,
} from "../tree/expression.js";

/** [lld] A native list keeps the target-typed collection expression and its capacity. An open block uses the receiver parameter for both Adopt and Create. A dense plain inline array calls Fixed.Create with one collection expression for the scoped span. Constants have no containing routine. A Child operand always has one. For a dense array-backed block give Adopt a collection expression in the original element order, including [] for zero elements. Create(0) uses the CLR empty array. Preserve each fill evaluation and release. */
/** [lld] Use the native Text.Literal descriptor directly over a quoted CLR literal. It has no per-use allocation or failing operation. */
/** [lld] Qualify exact requirement calls by their open receiver type and retain the receiver as the first argument. */
export function operand(symbols: Symbols, row: Routine | null, value: Operand): string {
    design();
}

/** [lld] Pass a projected receiver to Loan.From with the byref adapter as its projection. Other calls invoke the selected method directly. Append the selected static worker method, when present, after all written adapter arguments. */
/** [lld] An extension call evaluates the same first argument with the selected loan conversion, then the remaining arguments. All indirect entries retain the original static signature. */
export function invocation(symbols: Symbols, row: Routine, value: Invoke, lead: string, indent: string | null): string {
    design();
}

export function machine(symbols: Symbols, row: Routine, value: MachineUnit, site: string, kept: boolean): string {
    design();
}

/** [lld] Render composed native operands by index in the supplied routine, parenthesizing by precedence and associativity. A local task passes the nullable execution by reference on a job wait and creates it on demand for a cursor gate. An explicit activation supplies itself. A closure environment is nested in CompilerServices. Qualify its type for both initialization and the Binding policy in a method emitted on its receiver struct. */
/** [lld] Print a checked element as At with the original fault site. Keep a signed-to-unsigned index conversion only for a non-uint operand. Compose syntax operands at the use site. Apply expression lookup to static receivers and type lookup to generic arguments before printing the call. */
export function expression(symbols: Symbols, row: Routine, value: Expression, site: string): string {
    design();
}

/** [lld] Construct the selected tag and payload together for an expression or a public import. Use just the typed arm class for separate storage and the inline field otherwise. Absence is the default value. Resolve the receiver of a named Absent member in expression position. */
export function tagged(symbols: Symbols, type: Type, armIndex: uint32, value: string): string {
    design();
}

/** [lld] Read a possible fault location from this expression in the current routine. Pass no site argument when the writer omits locations. */
/** [lld] In an already grouped position omit outer parentheses around a binary expression or a tag test. Retain selected casts, overflow context and child grouping. */
export function directCode(symbols: Symbols, row: Routine, index: uint32): string {
    design();
}

/** [lld] Return a direct CLR address for an authorized initializer. A conditional requires two native addresses. Reject properties, cells, saves and conversions without discarding the original value path. */
export function initialAddress(symbols: Symbols, row: Routine, index: uint32): string | null {
    design();
}

/** [lld] A stored block element address uses the machine indexed loan operation with its original operands. A confined native element stays a ref. Preserve a nested payload conversion as a single operand. A direct expression can omit the outer group. */
export function childCode(symbols: Symbols, row: Routine, index: uint32): string {
    design();
}

/** [lld] Print a view binding using a borrowed range, a stored loan or a transferred record according to the selected storage. */
function viewBinding(symbols: Symbols, value: View): string {
    design();
}

/** [lld] Pop or take the selected element once and encode presence with the supplied arm tag. Keep the empty list unchanged. For a single representation such as never[] popped as null, return the element directly when present and default on empty. Only a tagged result has a payload field. */
function optionalElement(symbols: Symbols, value: OptionalElement): string {
    design();
}

/** [lld] Emit text parts as ordered native arguments. Let the span element type convert literal and Text inputs and preserve explicit format selection for other types. Single retains its one-part behavior. */
function runtimeExpression(symbols: Symbols, row: Routine, call: TextCall, site: string): string {
    design();
}

/** [lld] Omit the outer pair only at a whole expression. In the test keep a nested conditional grouped. Preserve both arms of a ref conditional as places. */
function choiceCode(symbols: Symbols, row: Routine, value: Conditional, grouped: boolean): string {
    design();
}

/** [lld] Rank the C# binary operations used by the numeric writer. Return zero for unknown operators, which always keep explicit grouping. */
function precedence(operator: string): uint32 {
    design();
}

/** [lld] Keep a child grouped when it binds more weakly than the parent or is a right child of equal precedence. Omit outer pattern parentheses under && and ||. Never reassociate arithmetic or let an unchecked context reach unprotected operands. */
function binaryOperand(symbols: Symbols, row: Routine, value: Operand, parent: Binary, right: boolean): string {
    design();
}

/** [lld] At an explicit scalar declaration, use C# implicit widening for a direct operand of the same built-in conversion. Preserve truncation, intermediate widths, user conversions and unary operations. */
export function declarationCode(symbols: Symbols, row: Routine, index: uint32, target: string): string {
    design();
}

/** [lld] Omit a redundant conversion on a native floating sign. Pass the enclosing unchecked context only through compatible modular operations. Preserve its original parentheses, conversions and source site. Other operands use the normal printer. */
function arithmeticOperand(symbols: Symbols, row: Routine, value: Operand, wrapped: boolean): string {
    design();
}

/** [lld] Use unchecked only when the Binary requires it. Adjacent modular calculations can share it. A required cast alone never makes an operation modular. In a nested binary keep the parentheses and any explicit narrowing cast. Small floating operations retain their individual rounding. Text allows equality and inequality only. Use == and != and reject any other text relation as an invariant violation. Print a literal as a native string only on the right of a Text comparison. A literal on the left can move after the sole evaluated operand. Keep a Text operand for two literals. A target-typed default must name Text before overload resolution. */
function binaryExpression(symbols: Symbols, row: Routine, value: Binary, wrapped: boolean, grouped: boolean): string {
    design();
}

/** [lld] Cast at the original operand. Apply unchecked only for a modular Cast lacking an enclosing unchecked scope. Never infer modular behavior from the width or sign. A trapping numeric conversion still uses its selected helper and site. */
function castExpression(symbols: Symbols, row: Routine, value: Cast, site: string, wrapped: boolean): string {
    design();
}

/** [lld] Test the tag once. For a negated single arm use is not. Preserve grouped alternatives and the polarity of a CLR nullable test. The whole test only needs parentheses where its enclosing expression does not already group it. */
function armCondition(symbols: Symbols, row: Routine, test: ArmTest, negative: boolean, grouped: boolean): string {
    design();
}

/** [lld] Measure the head and suffix around a parameter list. Try the whole list on one indented continuation before expanding to individual arguments. */
export function parameterList(head: string, inputs: string[], tail: string, indent: string): string {
    design();
}

/** [lld] Measure an expression together with its statement prefix, indentation and closing delimiter. Keep a fitting expression compact. For a longer expression break at typed child boundaries. Continue a Boolean chain at the same operator, preserving every differently grouped child. A conditional keeps both arms lazy and places both ref modifiers inside a grouped ref choice. Give each conversion switch arm its own line. A null indent requests the compact candidate for an enclosing writer. */
export function lineValue(symbols: Symbols, row: Routine, index: uint32, lead: string, indent: string | null): string {
    design();
}

/** [lld] Print only the active arm expression where its target is known. Otherwise supply the destination conversion explicitly. For an interface or ambiguous arm invoke the corresponding named factory. */
function presentArm(symbols: Symbols, type: Type, arm: uint32, value: string, contextual: boolean): string {
    design();
}

/** [lld] Return the type explicitly constructed by a direct call, with the open application when selected. The invocation and the declaration use this same decision. */
export function construction(symbols: Symbols, value: Invoke): string | null {
    design();
}
