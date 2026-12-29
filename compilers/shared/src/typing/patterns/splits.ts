import { issuePATTERN04 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { spelling } from "../../names/declarations/declaration.js";
import { ungroup } from "../../names/modules/resolution.js";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { Call, Member } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { GapPart, Part, PartName, Parts } from "../../syntax/nodes/parts.js";
import { kindArray } from "../../types/domains/domains.js";
import { builtHalves } from "../../types/builtins/operations.js";
import { PassingMode } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../rows/body.js";
import { settled } from "../closures/callables.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty, ResourceCall, type TypedExpression } from "../rows/expressions.js";
import { Destination } from "../places/findings.js";
import { Local, type LocalId } from "../rows/locals.js";
import { itemAt, partsAt, type Steps } from "./steps.js";
import { rights } from "../places/places.js";
import { viewed } from "../values/slices.js";
import { Splitting } from "../rows/statements.js";
import { Grant, lasting } from "../places/transfers.js";

// The call on the right side of a pattern of positions that can be the split of an array, a list or a slice. The type of its
// receiver decides that later.
export function halvesOf(context: Context, pattern: NodeId, source: NodeId): NodeId | null {
    const syntax = context.bindings.syntax();
    const data = syntax.production(pattern);
    const call = ungroup(syntax, source);
    const form = syntax.production(call);
    if (!is<Parts>(data) || data.named || !is<Call>(form)) {
        return null;
    }
    const callee = ungroup(syntax, form.callee.of(call));
    const member = syntax.production(callee);
    return is<Member>(member) && spelling(syntax, member.name.of(callee)) === "split" ? call : null;
}

export function splits(rows: TypedRows, id: ExpressionId): boolean {
    const form = rows.expressions.at(id).meaning;
    return is<ResourceCall>(form) && form.operation.same(builtHalves);
}

// Whether the position is proved to be inside. A known one that is outside was refused before.
function proved(context: Context, rows: TypedRows, id: ExpressionId): boolean {
    const call = rows.expressions.at(id).meaning;
    if (!is<ResourceCall>(call)) {
        return false;
    }
    const types = context.headers.types();
    const known = types.kind(call.type).same(kindArray) && types.size(types.extent(call.type)) !== null;
    return known && is<Scalar>(rows.known.constant(rows.expressions, rows.argument(call.first, 1)));
}

// `const [head, tail] = list.split(at)`, or `let [head, tail]: mut<Slice<T>> = list.split(at)`. A type is that of each half, and says whether it can be changed.
export class Halving implements ImplicitlyCopyable {
    private readonly pattern: NodeId;
    private readonly annotation: NodeId | null;
    private readonly variable: boolean;

    constructor(pattern: NodeId, annotation: NodeId | null, variable: boolean) {
        this.pattern = pattern;
        this.annotation = annotation;
        this.variable = variable;
    }

    // One or two names without anything else. A half can be left out, but not both.
    private admits(context: Context, reports: mut<Reports>): boolean {
        const syntax = context.bindings.syntax();
        const data = partsAt(context, this.pattern);
        let names: uint32 = 0;
        for (let position: uint32 = 0; position < data.items.count; position += 1) {
            const node = itemAt(context, this.pattern, position);
            const item = syntax.production(node);
            if (is<GapPart>(item)) {
                continue;
            }
            names += 1;
            if (is<Part>(item) && item.other === null && is<PartName>(syntax.production(item.target.of(node)))) {
                continue;
            }
            reports.report(Finding.plain(issuePATTERN04, syntax.span(node), null));
            return false;
        }
        if (names !== 0 && data.items.count < 3) {
            return true;
        }
        reports.report(Finding.plain(issuePATTERN04, syntax.span(this.pattern), null));
        return false;
    }

    // The call as the names hold its halves, or null after a finding.
    private held(
        context: mut<Context>,
        rows: mut<TypedRows>,
        call: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const value: TypedExpression = rows.expressions.at(call);
        const annotation = this.annotation;
        const written = annotation === null ? null : context.headers.typeAt(annotation);
        if (
            annotation !== null &&
            written !== null &&
            !Destination.value(written, annotation).fits(context, rows, value.node, value, reports)
        ) {
            return null;
        }
        const mode =
            annotation === null
                ? rights(context, rows, value).content
                : new PassingMode(context.headers.loanAccess(annotation));
        const grant = Grant.binding(mode, value.type);
        const id = viewed(context, rows, grant, call, reports);
        const row: TypedExpression = rows.expressions.at(id);
        if (
            is<Faulty>(row.meaning) ||
            !grant.accepts(context, rows, row, reports) ||
            !lasting(context, rows, id, reports)
        ) {
            return null;
        }
        return mode.mutable() || settled(context, rows, id, reports) ? id : null;
    }

    // Null if the half has no name.
    private name(context: Context, rows: mut<TypedRows>, position: uint32, call: ExpressionId): LocalId | null {
        const syntax = context.bindings.syntax();
        if (partsAt(context, this.pattern).items.count <= position) {
            return null;
        }
        const node = itemAt(context, this.pattern, position);
        const item = syntax.production(node);
        if (!is<Part>(item)) {
            return null;
        }
        const site = item.target.of(node);
        const data = syntax.production(site);
        if (!is<PartName>(data)) {
            throw new Error("Expected the name of a half");
        }
        const row: TypedExpression = rows.expressions.at(call);
        const mode = rights(context, rows, row).content;
        const name = data.name.of(site);
        return rows.locals.declare(
            site,
            new Local(name, spelling(syntax, name), row.type, mode, this.variable && mode.mutable()),
        );
    }

    // Adds the statement that makes both halves.
    bind(
        context: mut<Context>,
        rows: mut<TypedRows>,
        steps: mut<Steps>,
        call: ExpressionId,
        reports: mut<Reports>,
    ): void {
        const id = this.admits(context, reports) ? this.held(context, rows, call, reports) : null;
        if (id === null) {
            steps.sound = false;
            return;
        }
        const fails = !proved(context, rows, id);
        const first = this.name(context, rows, 0, id);
        const second = this.name(context, rows, 1, id);
        steps.add(context, rows, this.pattern, new Splitting(id, first, second, fails), reports);
    }
}
