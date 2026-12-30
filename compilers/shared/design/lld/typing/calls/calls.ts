/** [lld]
 * A direct binder head denotes a conversion only if it is a type parameter and all choices
 * are numeric. Use the same arity, argument and result rules as a named numeric domain.
 * A static type application has zero ordinary operands. Preserve the actual
 * argument list node for both written forms and use ordinary family selection.
 * Owns: Selection of a declared function and input expectations
 * Excludes: Runtime dispatch
 */

import { TypeApplication } from "../../syntax/nodes/type-syntax.js";
import { design } from "../../design.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { parameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Family } from "../../names/declarations/symbol.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type Siblings } from "../../syntax/nodes/children.js";
import { Call, Construct } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { TypeId, TypeRange } from "../../types/rows/type-rows.js";
import { type Collection } from "../collections/arrays.js";
import type { SpreadList } from "../collections/spread.js";
import type { TypedRows } from "../rows/body.js";
import { FunctionValue } from "../closures/callables.js";
import type { Context } from "../context/context.js";
import { CharacterCall, ScalarCall } from "../values/conversions.js";
import { DefaultObject, type ExpressionId } from "../rows/expressions.js";
import { NewError } from "../branches/errors.js";
import { Destination } from "../places/findings.js";
import { Overloads } from "../inference/overloads.js";
import { Pattern } from "../values/patterns.js";
import { type ResourceMember, ResourceUse } from "../resources/resources.js";
import { type Receiver } from "../inference/interfaces.js";
import { constructed, PartialCall, CallArguments, SuppliedReceiver } from "../inputs/callee.js";
import { type Selected } from "../rows/targets.js";
import { Grant, Explicit } from "../places/transfers.js";

export class DeclaredCall implements ImplicitlyCopyable {
    readonly target: Selected;
    readonly result: TypeId;
    readonly receiver: ExpressionId | null;

    constructor(target: Selected, result: TypeId, receiver: ExpressionId | null) {
        design();
    }

    input(context: Context, position: uint32): Destination {
        design();
    }

    grant(context: Context, position: uint32): Grant {
        design();
    }

    acceptsReceiver(context: Context, rows: TypedRows, reports: mut<Reports>): boolean {
        design();
    }
}

export class OpenCall implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;

    constructor(declaration: DeclarationId, inputs: TypeRange) {
        design();
    }

    input(context: Context, position: uint32): Destination {
        design();
    }

    grant(context: Context, position: uint32): Grant {
        design();
    }
}

export type Construction = Overloads | DeclaredCall | OpenCall | PartialCall | DefaultObject | Collection | NewError;
export type Selection =
    | Overloads
    | FunctionValue
    | PartialCall
    | Collection
    | SpreadList
    | NewError
    | ResourceUse
    | DeclaredCall
    | OpenCall
    | ScalarCall
    | CharacterCall
    | Explicit
    | Pattern;

export class Invocation implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly call: NodeId;
    readonly inputs: Siblings;
    readonly supplied: NodeId | null;
    readonly expected: TypeId | null;
    readonly quoted: uint32;
    readonly operator: OperatorUse | null;
    readonly base: SuppliedReceiver | null;

    constructor(
        node: NodeId,
        call: NodeId,
        data: Call | TypeApplication | Construct | Siblings | CallArguments | OperatorUse,
        expected: TypeId | null,
    ) {
        design();
    }

    acknowledged(): boolean {
        design();
    }

    withBase(syntax: Syntax, site: NodeId, receiver: ExpressionId): Invocation {
        design();
    }

    quoting(bindings: Bindings, like: DeclarationId): Invocation {
        design();
    }

    callee(syntax: Syntax): NodeId {
        design();
    }

    count(): uint32 {
        design();
    }

    argument(bindings: Bindings, position: uint32): NodeId {
        design();
    }

    quotedArgument(bindings: Bindings, index: uint32): NodeId {
        design();
    }

    written(syntax: Syntax, slot: uint32): NodeId {
        design();
    }

    spreads(syntax: Syntax): boolean {
        design();
    }

    refusesSpread(syntax: Syntax, site: NodeId | null, reports: mut<Reports>): boolean {
        design();
    }

    gathered(bindings: Bindings, id: DeclarationId): uint32 | null {
        design();
    }

    parameterSlot(bindings: Bindings, id: DeclarationId, position: uint32): uint32 {
        design();
    }

    parameter(bindings: Bindings, id: DeclarationId, position: uint32): NodeId {
        design();
    }

    place(context: Context, target: DeclaredCall | PartialCall | OpenCall, position: uint32): Destination {
        design();
    }

    site(bindings: Bindings, id: DeclarationId, position: uint32): NodeId {
        design();
    }

    signed(bindings: Bindings, slot: uint32): uint32 | null {
        design();
    }

    suits(bindings: Bindings, id: DeclarationId): boolean {
        design();
    }

    miscounted(bindings: Bindings, id: DeclarationId): Finding | null {
        design();
    }

    arity(syntax: Syntax, site: NodeId, expected: uint32, reports: mut<Reports>): boolean {
        design();
    }

    primitiveArity(syntax: Syntax, site: NodeId, count: uint32, parameters: uint32, reports: mut<Reports>): boolean {
        design();
    }

    typeArgument(syntax: Syntax): NodeId | null {
        design();
    }

    declared(
        context: mut<Context>,
        id: DeclarationId,
        receiver: Receiver | null,
        constructed: TypeId | null,
        reports: mut<Reports>,
    ): DeclaredCall | OpenCall | PartialCall | null {
        design();
    }

    candidate(
        context: mut<Context>,
        id: DeclarationId,
        receiver: Receiver | null,
        constructed: TypeId | null,
        reports: mut<Reports>,
    ): DeclaredCall | PartialCall | null {
        design();
    }

    chosen(
        context: mut<Context>,
        family: Family,
        receiver: Receiver | null,
        constructed: TypeId | null,
        reports: mut<Reports>,
    ): Overloads | DeclaredCall | OpenCall | PartialCall | null {
        design();
    }

    /** [lld] A quoted read has no callable value. Relate the error to its declaration. */
    through(
        context: Context,
        rows: TypedRows,
        callee: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): FunctionValue | null {
        design();
    }

    construct(context: mut<Context>, rows: TypedRows, data: Construct, reports: mut<Reports>): Construction | null {
        design();
    }

    member(
        context: mut<Context>,
        rows: TypedRows,
        callee: NodeId,
        target: ResourceMember,
        reports: mut<Reports>,
    ): ResourceUse | null {
        design();
    }

    select(context: mut<Context>, callee: NodeId, reports: mut<Reports>): Selection | null {
        design();
    }
}

export class OperatorUse implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly overloads: Overloads;
    readonly left: ExpressionId | null;
    readonly right: ExpressionId | null;

    constructor(node: NodeId, overloads: Overloads, left: ExpressionId | null, right: ExpressionId | null) {
        design();
    }

    invocation(): Invocation {
        design();
    }
}
