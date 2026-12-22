import { implicitCopy, supportsCopy } from "../types/relations.js";
import { libraryKind, atomicDomain, kindAbsence, kindAtomic, kindGuard, kindMutex, kindShared, kindString,
    kindVoid, kindWeak } from "../types/domains.js";
import { libraryAtomic, libraryError } from "../names/standard.js";
import { legacyArgumentCount, legacySpelling } from "../syntax/legacy.js";
import { IdList } from "../base/id-list.js";
import { issueBODY04, issueBODY05, issueCALL02, issueFIELD04, issueFIELD06, issueLOCK01, issueRESOURCE01,
    issueSIG03 } from "../diagnostics/codes.js";
import { typeName } from "../types/type-names.js";
import { actLocalRead, actPayloadCopy, actPayloadPlace, actPayloadRead, actResourceConstructor, actResourceName } from "./action-kinds.js";
import type { ExpressionPosition } from "./position.js";
import { type CoreDeclaration } from "../names/core.js";
import { type NodeId } from "../syntax/node.js";
import { type TypeId, type TypeDomain } from "../base/ids.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { mut } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { ownedPassing, readPassing, ParameterList } from "../types/type-rows.js";
import type { Types } from "../types/formation.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import type { Action } from "./action-columns.js";
import { evaluation } from "./call-actions.js";
import { type ResourceOperation, resourceWeaken, resourceUpgrade, resourceLock, resourceLoad, resourceStore,
    ResourceTarget } from "./storage-actions.js";

export function constructResource(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, node: NodeId,
    resource: CoreDeclaration, reports: mut<Reports>): Action | null {
    const target = syntax.child(node, 0);
    const name = syntax.child(target, 0);
    const supplied = syntax.childCount(target) - 1;
    if (resource.arity() !== supplied) {
        reports.report(Finding.difference(issueSIG03, syntax.span(target), null, resource.arity(), supplied));
        return null;
    }
    if (legacyArgumentCount(syntax, node) !== 1) {
        reports.report(Finding.difference(issueCALL02, syntax.span(node), syntax.span(target), 1, legacyArgumentCount(syntax, node)));
        return null;
    }
    let inputs = new IdList<TypeDomain>();
    let parameters = new ParameterList();
    if (resource.denotes(libraryError)) {
        parameters.append(headers.editTypes().primitive(kindString), ownedPassing);
    } else {
        const argument = syntax.child(target, 1);
        const payload = headers.typeAt(argument);
        if (payload === null || !headers.requireInput(payload, reports, syntax.span(argument))) return null;
        if (resource.denotes(libraryAtomic) && !atomicDomain(headers.types().kind(payload))) {
            reports.report(Finding.plain(issueRESOURCE01, syntax.span(argument), syntax.span(name)));
            return null;
        }
        inputs.append(payload);
        parameters.append(payload, ownedPassing);
    }
    const type = headers.editTypes().library(libraryKind(resource), inputs);
    builder.decide(name, evaluation(actResourceName, type));
    builder.decide(target, evaluation(actResourceConstructor, type));
    const binding = headers.types().ownedBinding();
    return builder.output.ops.addResourceBuild(type, resource, headers.editTypes().callable(parameters, type, binding));
}

function payloadValue(builder: mut<BodyBuilder>, syntax: Syntax, types: Types, owner: NodeId, node: NodeId, base: Action, subject: NodeId, trial: boolean,
    writes: mut<Initialization>, position: ExpressionPosition, owned: boolean, reports: mut<Reports>): Action | null {
    const guarded = types.kind(base.type).same(kindGuard);
    const name = syntax.child(node, 1);
    const guard = guarded && base.kind.same(actLocalRead) ? builder.output.ops.local.get(base).local : null;
    const root = writes.projectionBase(builder.output.ops, syntax, owner, types, subject, base);
    if (guarded && (root === null || guard === null)) {
        reports.report(Finding.plain(issueLOCK01, syntax.span(node), null));
        return null;
    }
    if (position.destination() && !guarded && !trial) {
        reports.report(Finding.plain(issueFIELD06, syntax.span(name), syntax.span(syntax.child(node, 0))));
        return null;
    }
    const storage = types.argument(base.type, 0);
    const place = root === null ? null : writes.places().payload(root, storage);
    const type = place === null || position.write() ? storage : writes.view(place);
    if (!trial && owned && !supportsCopy(types, type, implicitCopy, reports, syntax.span(node))) {
        if (!reports.stopped()) reports.report(Finding.difference(issueBODY04, syntax.span(node),
            syntax.span(name), "ImplicitlyCopyable", typeName(types.kind(type))));
        return null;
    }
    return builder.output.ops.addPayloadSelection(position.destination() ? actPayloadPlace : owned ? actPayloadCopy : actPayloadRead, type, storage, place, guard);
}

export function resourceMember(builder: mut<BodyBuilder>, syntax: Syntax, types: mut<Types>, owner: NodeId, node: NodeId, base: Action,
    subject: NodeId, trial: boolean, writes: mut<Initialization>, position: ExpressionPosition,
    owned: boolean, reports: mut<Reports>): Action | null {
    const name = syntax.child(node, 1);
    const key = legacySpelling(syntax, name);
    const family = types.kind(base.type);
    if (key === "value" && (family.same(kindGuard) || family.same(kindShared))) {
        return payloadValue(builder, syntax, types, owner, node, base, subject, trial, writes, position, owned, reports);
    }
    const receiver = syntax.child(node, 0);
    const operation: ResourceOperation | null = family.same(kindShared) && key === "weak" ? resourceWeaken
        : family.same(kindWeak) && key === "upgrade" ? resourceUpgrade
        : family.same(kindMutex) && key === "lock" ? resourceLock
        : family.same(kindAtomic) && key === "load" ? resourceLoad
        : family.same(kindAtomic) && key === "store" ? resourceStore : null;
    if (operation === null || !position.callee()) {
        reports.report(operation === null ? Finding.plain(issueFIELD04, syntax.span(name), null) : Finding.expected(issueBODY05, syntax.span(name),
            null, "Callable"));
        return null;
    }
    const input = types.argument(base.type, 0);
    let parameters = new ParameterList();
    let result: TypeId;
    if (operation.same(resourceLoad)) result = input;
    else if (operation.same(resourceStore)) {
        parameters.append(input, readPassing);
        result = types.primitive(kindVoid);
    } else {
        let inputs = new IdList<TypeDomain>();
        inputs.append(input);
        result = types.library(operation.same(resourceWeaken) ? kindWeak : operation.same(resourceLock) ? kindGuard : kindShared, inputs);
        if (operation.same(resourceUpgrade)) {
            inputs.clear();
            inputs.append(result);
            inputs.append(types.primitive(kindAbsence));
            const optional = types.union(inputs, reports, syntax.span(node));
            if (optional === null) return null;
            result = optional;
        }
    }
    const binding = types.ownedBinding();
    const signature = types.callable(parameters, result, binding);
    return builder.output.ops.addResourceTarget(new ResourceTarget(signature, receiver, operation));
}
