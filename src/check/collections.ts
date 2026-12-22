import { legacyArgumentCount, legacyFirstArgument, legacyStaticLiteral, legacyTypeArguments } from "../syntax/legacy.js";
import { IdList } from "../base/id-list.js";
import { chargeCandidate, chargeSubstitution } from "../diagnostics/dimensions.js";
import { issueCALL02, issueCALL03, issueSIG03 } from "../diagnostics/codes.js";
import { kindAbsence, kindBoolean, kindFin, kindFixedArray, kindUInt32 } from "../model/type-kinds.js";
import { typeName } from "../model/type-names.js";
import { actArrayName, actArrayTarget, actFinFactory, actStaticArgument } from "./action-kinds.js";
import { valueMode } from "../types/origins.js";
import type { CoreDeclaration } from "../model/core.js";
import { type NodeId } from "../syntax/node.js";
import { type TypeId, type TypeDomain } from "../base/ids.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import type { mut, uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { readPassing, ParameterList } from "../types/type-rows.js";
import type { Types } from "../types/formation.js";
import { accepts } from "../types/relations.js";
import type { BodyBuilder } from "./contexts.js";
import type { PendingOperands } from "./literals.js";
import type { Action } from "./action-columns.js";
import { CollectionHead, FinFrom } from "./storage-actions.js";
import { evaluation } from "./call-actions.js";

export function checkArrayShape(types: Types, extent: TypeId, required: uint32 | null, site: Span,
    origin: Span, reports: mut<Reports>): boolean {
    if (required === null) return true;
    const size = types.size(extent);
    if (size === null || required === size) return true;
    reports.report(Finding.difference(issueCALL02, site, origin, size, required));
    return false;
}

export function arrayTarget(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, node: NodeId,
    collection: CoreDeclaration, reports: mut<Reports>): Action | null {
    const target = syntax.child(node, 0);
    const name = syntax.child(target, 0);
    const supplied = syntax.childCount(target) - 1;
    if (supplied !== collection.arity()) {
        reports.report(Finding.difference(issueSIG03, syntax.span(target), null, collection.arity(), supplied));
        return null;
    }
    if (!reports.admitWork(chargeSubstitution, supplied, syntax.span(target))) return null;
    const first = syntax.child(target, 1);
    const element = headers.typeAt(first);
    const extent = headers.typeAt(syntax.child(target, 2));
    if (element === null || extent === null || !headers.requireInput(element, reports, syntax.span(first))) return null;
    const count = legacyArgumentCount(syntax, node);
    const kind = headers.types().kind(element);
    let implicit = false;
    if (count === 0 && !headers.types().emptyExtent(extent)) {
        if (kind.numeric() || kind.same(kindBoolean)) implicit = true;
        else {
            const absence = headers.editTypes().primitive(kindAbsence);
            implicit = accepts(headers.types(), element, absence, reports, syntax.span(node));
        }
    }
    const required = implicit ? null : count;
    if (reports.stopped() || !checkArrayShape(headers.types(), extent, required, syntax.span(node), syntax.span(target), reports)) return null;
    let inputs = new IdList<TypeDomain>();
    inputs.append(element);
    inputs.append(extent);
    const type = headers.editTypes().library(kindFixedArray, inputs);
    const arrayName = builder.output.ops.addCollectionHead(new CollectionHead(actArrayName, type, collection));
    builder.decide(name, arrayName);
    const arrayTarget = builder.output.ops.addCollectionHead(new CollectionHead(actArrayTarget, type, collection));
    builder.decide(target, arrayTarget);
    return builder.output.ops.addArrayBuild(type, collection, required);
}

function checkOperands(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, node: NodeId,
    required: TypeId, literals: PendingOperands | null, reports: mut<Reports>): boolean {
    const count = legacyArgumentCount(syntax, node);
    if (!reports.admitWork(chargeCandidate, count, syntax.span(node))) return false;
    const first = legacyFirstArgument(syntax, node);
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const operand = syntax.child(node, first + slot);
        if (literals !== null && literals.hasLiteral(first + slot)) {
            if (!literals.literal(first + slot).commit(syntax, builder, headers.editTypes(), operand, required, reports)) return false;
            continue;
        }
        const actual = builder.actionType(operand);
        if (actual === null) return false;
        if (!builder.fit(syntax, headers, operand, required, actual, valueMode, reports)) {
            if (!reports.stopped()) reports.report(Finding.difference(issueCALL03, syntax.span(operand),
                syntax.span(syntax.child(node, 0)), typeName(headers.types().kind(required)), typeName(headers.types().kind(actual))));
            return false;
        }
    }
    return true;
}

export function checkArray(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, node: NodeId,
    target: Action, literals: PendingOperands | null, reports: mut<Reports>): Action | null {
    const element = headers.types().argument(target.type, 0);
    return checkOperands(syntax, headers, builder, node, element, literals, reports) ? target : null;
}

export function checkFactory(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, call: NodeId,
    collection: CoreDeclaration, literals: PendingOperands | null, reports: mut<Reports>): FinFrom | null {
    const callee = syntax.child(call, 0);
    const list = legacyTypeArguments(syntax, call);
    if (list === null || syntax.childCount(list) !== 1) {
        reports.report(Finding.difference(issueSIG03, syntax.span(list ?? callee),
            null, 1, list === null ? 0 : syntax.childCount(list)));
        return null;
    }
    const count = legacyArgumentCount(syntax, call);
    if (count !== 1) {
        reports.report(Finding.difference(issueCALL02, syntax.span(call), syntax.span(callee), 1, count));
        return null;
    }
    const term = syntax.child(list, 0);
    const extent = headers.typeAt(term);
    if (extent === null) return null;
    const input = headers.editTypes().primitive(kindUInt32);
    if (!checkOperands(syntax, headers, builder, call, input, literals, reports)) return null;
    let args = new IdList<TypeDomain>();
    args.append(extent);
    let cases = new IdList<TypeDomain>();
    cases.append(headers.editTypes().library(kindFin, args));
    cases.append(headers.editTypes().primitive(kindAbsence));
    const result = headers.editTypes().union(cases, reports, syntax.span(call));
    if (result === null) return null;
    let parameters = new ParameterList();
    parameters.append(input, readPassing);
    const binding = headers.types().ownedBinding();
    const signature = headers.editTypes().callable(parameters, result, binding);
    const target = new CollectionHead(actFinFactory, signature, collection);
    if (legacyStaticLiteral(syntax, term) || builder.inputSource(term) !== null) builder.decide(term, evaluation(actStaticArgument, extent));
    return new FinFrom(result, target);
}
