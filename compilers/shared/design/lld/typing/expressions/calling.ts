/** [lld]
 * Pass a direct type binder head to call selection. A comptime value binder is an ordinary
 * value, including when it is the callee. Only a written number immediately supplied
 * to a numeric conversion receives the conversion's destination as a literal context.
 * Route a bound WrappingOperator to arithmetic before ordinary overload or carrier lookup.
 * Check one operand for negation and two otherwise. Type the value operands as peers, using the
 * selected integer type for literals. An explicit type argument, if supplied, fixes that type.
 * Power's second operand is uint32. Visit each operand once in source order. Complete the same
 * typed numeric expression as for an operator. No call to a library body remains in this case.
 * Dispatch a member call on a type binder through the ordinary requirement
 * candidates. No expression is evaluated for an omitted receiver.
 * Owns: The steps of a call and of an array literal: what is called, and which inputs wait for it
 * Excludes: Selection of a declaration, operators
 * Resolve an ordinary call head first. In type conversion position
 * complete the named alias application, including its own checks. A
 * Refinement takes one base argument by the usual contextual argument
 * rules. No value binding, function object or class constructor is made.
 * The primitive head for extraction must name the exact base.
 */

import { TypeApplication } from "../../syntax/nodes/type-syntax.js";
import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import { Call, Construct, Member, Index } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { Apply } from "../calls/application.js";
import { Selector, Elements, FirstElement, Listed, Method, WrappingInput, FirstInput, Through } from "./tasks.js";
import { SelectField } from "../collections/members.js";
import { Request } from "../choices/operands.js";
import { Stack } from "./stack.js";

export class Calls {
    stack: Stack;

    constructor() {
        design();
    }

    staticValue(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        request: Request,
        data: Member,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    call(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        request: Request,
        data: Call | TypeApplication | Construct,
        reports: mut<Reports>,
    ): void {
        design();
    }

    /** [lld] Finish an integer-only call through arithmetic selection, including per-instance closure.
     * The exponent is uint32. An explicit type must agree with the operand. Preserve source order. */
    wrappingInput(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: WrappingInput,
        reports: mut<Reports>,
    ): void {
        design();
    }

    firstInput(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: FirstInput,
        reports: mut<Reports>,
    ): void {
        design();
    }

    subscript(this: mut<Calls>, request: Request, node: NodeId, data: Index, trusted: boolean): void {
        design();
    }

    project(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: Selector | SelectField,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    literal(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        listed: Listed,
        reports: mut<Reports>,
    ): void {
        design();
    }

    alike(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        first: FirstElement,
        reports: mut<Reports>,
    ): void {
        design();
    }

    gather(this: mut<Calls>, context: Context, rows: mut<TypedRows>, task: Elements, reports: mut<Reports>): void {
        design();
    }

    typed(node: NodeId): ExpressionId | null {
        design();
    }

    solve(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, apply: Apply, reports: mut<Reports>): void {
        design();
    }

    settle(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): ExpressionId {
        design();
    }

    method(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, task: Method, reports: mut<Reports>): void {
        design();
    }

    through(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, task: Through, reports: mut<Reports>): void {
        design();
    }
}
