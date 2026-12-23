// The two operations around an `Unknown` whose types are not fixed: what goes in, and the number type that is asked for.
import { issueFIELD04, issueRESOURCE01, issueSIG03, issueUNKNOWN01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { IdList } from "../base/id-list.js";
import { spelling } from "../names/declaration.js";
import { shareable } from "../names/standard.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { crosses } from "../signatures/categories.js";
import { ClassHeader } from "../signatures/publication.js";
import type { NodeId } from "../syntax/node.js";
import { kindAbsence, kindBoolean, kindNever, kindString, kindUnknown } from "../types/domains.js";
import { builtUnknown } from "../types/operations.js";
import { ClassType, ownedPassing, type TypeId, type TypeRow } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import { settled } from "./callables.js";
import type { Context } from "./context.js";
import { type ExpressionId, Faulty, type TypedExpression } from "./expressions.js";
import { argumentAt } from "./resources.js";
import { Grant } from "./transfers.js";

// The type `N` of `v.asNumber<N>()`. `list` has the type arguments, and `callee` is what stands before them.
export function numberNamed(context: mut<Context>, callee: NodeId, list: NodeId | null, reports: mut<Reports>): TypeId | null {
    const syntax = context.bindings.syntax();
    const count: uint32 = list === null ? 0 : syntax.childCount(list);
    if (list === null || count !== 1) {
        reports.report(Finding.difference(issueSIG03, syntax.span(list ?? callee), null, 1, count));
        return null;
    }
    const argument = syntax.child(list, 0);
    const type = argumentAt(context, argument, reports);
    if (type === null || context.headers.types().kind(type).numeric()) return type;
    const site = context.bindings.syntax().span(argument);
    reports.report(Finding.plain(issueRESOURCE01, site, context.bindings.syntax().span(callee)));
    return null;
}

// Whether the library can use the object on another thread while the program holds its name.
function sharedHandle(context: Context, type: TypeId): boolean {
    const shape = context.headers.types().at(type).shape;
    if (!is<ClassType>(shape)) return false;
    const header = context.headers.at(shape.declaration);
    if (!is<ClassHeader>(header)) return false;
    const rule = header.rule;
    if (rule === null || !rule.handle()) return false;
    return crosses(context.bindings.syntax(), context.bindings.definition(shape.declaration), shareable) ?? false;
}

// `Unknown.from(value)`.
export class Wrapping implements ImplicitlyCopyable {
    private constructor() {}

    // `name` is the member after `Unknown`.
    static select(context: Context, name: NodeId, reports: mut<Reports>): Wrapping | null {
        const syntax = context.bindings.syntax();
        if (spelling(syntax, name) === "from") return new Wrapping();
        reports.report(Finding.plain(issueFIELD04, syntax.span(name), null));
        return null;
    }

    apply(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, id: ExpressionId, reports: mut<Reports>): ExpressionId | null {
        const value: TypedExpression = rows.expressions.at(id);
        if (is<Faulty>(value.meaning)) return null;
        const kind = context.headers.types().kind(value.type);
        const plain = kind.numeric() || kind.same(kindString) || kind.same(kindBoolean) || kind.same(kindAbsence) || kind.same(kindNever);
        if (!plain && !sharedHandle(context, value.type)) {
            const syntax = context.bindings.syntax();
            reports.report(Finding.plain(issueUNKNOWN01, syntax.span(value.node), null));
            return null;
        }
        if (!Grant.binding(ownedPassing, value.type).accepts(context, rows, value, reports) || !settled(context, rows, id, reports)) return null;
        let inputs = new IdList<TypedExpression>();
        inputs.append(id);
        const call = rows.resource(builtUnknown, value.type, inputs, value.type);
        const result = context.headers.editTypes().library(kindUnknown, new IdList<TypeRow>());
        return rows.expression(node, result, call);
    }
}
