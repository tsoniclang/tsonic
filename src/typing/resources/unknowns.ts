// The two operations around an `Unknown` whose types are not fixed: what goes in, and the number type that is asked for.
import { issueRESOURCE01, issueUNKNOWN01 } from "../../diagnostics/codes.js";
import { onlyArgument } from "../inputs/callee.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { IdList } from "../../base/identity/list.js";
import { spelling } from "../../names/declarations/declaration.js";
import { shareable } from "../../names/declarations/standard.js";
import { is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { ThreadClaim } from "../../signatures/types/threads.js";
import { ClassHeader } from "../../signatures/types/publication.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindAbsence, kindBoolean, kindNever, kindString, kindUnknown } from "../../types/domains/domains.js";
import { builtUnknown } from "../../types/builtins/operations.js";
import { ClassType, ownedPassing, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { settled } from "../closures/callables.js";
import type { Context } from "../context/context.js";
import { Arrival, type ExpressionId, Faulty, type TypedExpression } from "../rows/expressions.js";
import { unknownName } from "../places/missing.js";
import { argumentAt } from "./resources.js";
import { Grant } from "../places/transfers.js";

// The type `N` of `v.asNumber<N>()`. `list` has the type arguments, and `callee` is what stands before them.
export function numberNamed(context: mut<Context>, callee: NodeId, list: NodeId | null, reports: mut<Reports>): TypeId | null {
    const syntax = context.bindings.syntax();
    const argument = onlyArgument(syntax, callee, list, reports);
    if (argument === null) return null;
    const type = argumentAt(context, argument, callee, reports);
    if (type === null || context.headers.types().kind(type).numeric()) return type;
    const site = context.bindings.syntax().span(argument);
    reports.report(Finding.plain(issueRESOURCE01, site, context.bindings.syntax().span(callee)));
    return null;
}

// Whether the library can use the object on another thread while the program holds its name.
function sharedHandle(context: mut<Context>, type: TypeId, site: NodeId, reports: mut<Reports>): boolean {
    const shape = context.headers.types().at(type).shape;
    if (!is<ClassType>(shape)) return false;
    const header = context.headers.at(shape.declaration);
    if (!is<ClassHeader>(header)) return false;
    const rule = header.rule;
    if (rule === null || !rule.handle()) return false;
    const syntax = context.bindings.syntax();
    const claim = new ThreadClaim(syntax.span(site), type, shareable);
    return context.headers.requireThread(syntax, claim, reports);
}

// `Unknown.from(value)`.
export class Wrapping implements ImplicitlyCopyable {
    private constructor() {}

    // `name` is the member after `Unknown`.
    static select(context: Context, name: NodeId, reports: mut<Reports>): Wrapping | null {
        const syntax = context.bindings.syntax();
        if (spelling(syntax, name) === "from") return new Wrapping();
        reports.report(unknownName(syntax, name, null));
        return null;
    }

    apply(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, id: ExpressionId, reports: mut<Reports>): ExpressionId | null {
        const value: TypedExpression = rows.expressions.at(id);
        if (is<Faulty>(value.meaning)) return null;
        const kind = context.headers.types().kind(value.type);
        const plain = kind.numeric() || kind.same(kindString) || kind.same(kindBoolean) || kind.same(kindAbsence) || kind.same(kindNever);
        if (!plain && !sharedHandle(context, value.type, value.node, reports)) {
            const syntax = context.bindings.syntax();
            reports.report(Finding.plain(issueUNKNOWN01, syntax.span(value.node), null));
            return null;
        }
        if (!Grant.binding(ownedPassing, value.type).accepts(context, rows, value, reports) || !settled(context, rows, id, reports)) return null;
        let inputs = new IdList<TypedExpression>();
        inputs.append(id);
        const call = rows.resource(builtUnknown, value.type, inputs, new Arrival(value.type, null));
        const result = context.headers.editTypes().library(kindUnknown, new IdList<TypeRow>());
        return rows.expression(node, result, call);
    }
}
