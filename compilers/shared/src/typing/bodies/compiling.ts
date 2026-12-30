import type { Types } from "../../types/formation/formation.js";
// What can stand only where the compiler runs code. The source of one function decides it, and not who calls the function.
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueAST01, issueCONST03 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { bodyOf } from "../../names/bindings/locals.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { rowAt } from "../../platform/list.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import { typeHeadName, typeNameRole } from "../../syntax/tokens/leaves.js";
import { Identifier } from "../../syntax/nodes/production.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import {
    ArrayType,
    FunctionType,
    GroupedType,
    TypeApplication,
    TypeSequence,
    IntersectionType,
    UnionType,
} from "../../syntax/nodes/type-syntax.js";
import type { Quotation } from "../../types/formation/quotations.js";
import { StaticCalculation, Signature, UnionType as Union, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedBody, TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import {
    ArrowValue,
    DefaultObject,
    DirectCall,
    FunctionReference,
    QuotedRead,
    Required,
    type TypedExpression,
} from "../rows/expressions.js";
import { Range } from "../context/requests.js";
import { declaredOwner } from "../rows/targets.js";

const twoForms =
    "It has no value when the program runs. Work the result out with comptime(...), or write a parameter or a result with a type of an AST, so that only the compiler runs this function.";

function leads(context: mut<Context>, type: TypeId): boolean {
    return context.headers.leadsToAst(context.bindings, type);
}

// Whether the function takes, holds or gives an AST. Then only the compiler runs it.
function compiled(context: mut<Context>, body: TypedBody): boolean {
    const id: DeclarationId = context.declaration;
    const owner = declaredOwner(context.bindings, context.headers, id);
    if (owner !== null && leads(context, owner)) {
        return true;
    }
    const header = context.headers.at(id);
    const signature = is<CallableHeader>(header) ? header.signature : null;
    if (signature !== null && leads(context, signature)) {
        return true;
    }
    return leads(context, body.result.type);
}

class Uses {
    // The ends of the parts that the compiler runs, or that are no code of the program, by their first node.
    private inside: PairIndex;

    constructor() {
        this.inside = new PairIndex();
    }

    private leave(this: mut<Uses>, context: Context, node: NodeId): void {
        this.inside.insert(node.position, 0, context.bindings.syntax().subtreeEnd(node));
    }

    private wrong(context: mut<Context>, row: TypedExpression): boolean {
        const form = row.meaning;
        // The value of `comptime` has a rule of its own, CONST03.
        if (is<Required>(form)) {
            return form.made && leads(context, row.type);
        }
        if (is<DefaultObject | FunctionReference>(form)) {
            return leads(context, row.type);
        }
        if (!is<DirectCall>(form)) {
            return false;
        }
        const target = form.target;
        return leads(context, target.header.signature) || (target.owner !== null && leads(context, target.owner));
    }

    private report(context: Context, node: NodeId, reports: mut<Reports>): void {
        reports.report(Finding.hinted(issueAST01, context.bindings.syntax().span(node), null, twoForms));
    }

    expressions(this: mut<Uses>, context: mut<Context>, rows: TypedRows, reports: mut<Reports>): void {
        for (let i: uint32 = 0; i < rows.quotations.count(); i += 1) {
            this.leave(context, rows.quotations.at(new Id<Quotation>(i)).place);
        }
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const row = rows.expressions.at(rows.expressionAt(i));
            if (is<Required>(row.meaning)) {
                this.leave(context, row.node);
            }
        }
        const range = new Range(rows, 0, rows.expressions.count());
        for (let i = range.first; i < range.end; i += 1) {
            if (rows.hasRequests) {
                i = range.next(i);
            }
            const row = rows.expressions.at(rows.expressionAt(i));
            const form = row.meaning;
            if (is<ArrowValue>(form)) {
                const inner: borrow<TypedBody> = rowAt(rows.arrows, form.body);
                this.expressions(context, inner.rows, reports);
            } else if (is<QuotedRead>(form)) {
                const syntax = context.bindings.syntax();
                reports.report(
                    Finding.hinted(issueAST01, syntax.span(row.node), syntax.span(form.declaration), twoForms),
                );
            } else if (this.wrong(context, row)) {
                this.report(context, row.node, reports);
            }
            if (reports.stopped()) {
                return;
            }
        }
    }

    // The outermost written types. If one does not lead to an AST, none of its parts does.
    types(context: mut<Context>, body: NodeId, reports: mut<Reports>): void {
        const end = context.bindings.syntax().subtreeEnd(body);
        for (let position = body.position; position < end && !reports.stopped(); position += 1) {
            const last = this.inside.lookup(position, 0);
            if (last !== null) {
                position = last - 1;
                continue;
            }
            const node = new Id<Node>(position);
            const data = context.bindings.syntax().production(node);
            const written =
                is<
                    | TypeApplication
                    | ArrayType
                    | FunctionType
                    | IntersectionType
                    | UnionType
                    | GroupedType
                    | TypeSequence
                >(data) ||
                (is<Identifier>(data) && (data.role.same(typeNameRole) || data.role.same(typeHeadName)));
            const type = written ? context.headers.typeAt(node) : null;
            if (type === null) {
                continue;
            }
            if (leads(context, type)) {
                this.report(context, node, reports);
            }
            position = context.bindings.syntax().subtreeEnd(node) - 1;
        }
    }
}

// Reports what a function that runs has of an AST outside of `comptime`.
export function compilerPlaces(context: mut<Context>, body: TypedBody, reports: mut<Reports>): void {
    if (context.headers.types().calculation(context.declaration, 0) !== null) {
        const size = exportedSize(context.headers.types(), body.result.type, context.declaration);
        if (size !== null) {
            const syntax = context.bindings.syntax();
            const site = syntax.span(context.bindings.nameNode(context.declaration));
            reports.report(
                Finding.hinted(
                    issueCONST03,
                    site,
                    syntax.span(new Id<Node>(size.site)),
                    "The result type uses a size that is local to this body. Give the result a type using a parameter.",
                ),
            );
        }
    }
    if (context.bindings.quotedClass() === null || compiled(context, body)) {
        return;
    }
    let uses = new Uses();
    uses.expressions(context, body.rows, reports);
    const node = bodyOf(context.bindings.syntax(), context.bindings.definition(context.declaration));
    if (node !== null) {
        uses.types(context, node, reports);
    }
}

// A function value can carry a size in its inputs as well as its result.
function exportedSize(types: Types, type: TypeId, owner: DeclarationId): StaticCalculation | null {
    if (!types.open(type)) {
        return null;
    }
    const shape = types.at(type).shape;
    if (is<StaticCalculation>(shape)) {
        return shape.parameter === null && shape.declaration.same(owner) ? shape : null;
    }
    if (is<Signature>(shape)) {
        const result = exportedSize(types, shape.result, owner);
        if (result !== null) {
            return result;
        }
    }
    const parts = is<Signature>(shape)
        ? shape.inputs
        : is<Union>(shape)
          ? shape.alternatives
          : types.applied(type)
            ? types.actuals(type)
            : null;
    if (parts === null) {
        return null;
    }
    for (let i: uint32 = 0; i < parts.count; i += 1) {
        const term = exportedSize(types, types.argument(parts, i), owner);
        if (term !== null) {
            return term;
        }
    }
    return null;
}
