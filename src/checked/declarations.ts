import { is, Error, type uint32 } from "../platform/core.js";
import { type LocalValue, type ConstantValue, typeSource } from "../names/symbol.js";
import { legacyConstraintHead, legacyKind, legacyNameId, legacyParameter, legacyParameterCount,
    legacyRestricted, formInterface, formMethod } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { kindStaticValue, kindWildcard } from "../types/domains.js";
import { actStaticArgument, actTypeName, actTypeTest } from "../check/action-kinds.js";
import { headerAnnotation, headerConstraintApplication, headerImplements, headerMagnitude, headerOriginTerm,
    headerParameter, headerParameterName, headerSignatureInput, headerSignatureName, headerStaticArgument,
    headerTypeHead, headerTypeName } from "../check/header-uses.js";
import type { Bindings } from "../names/scopes.js";
import type { Bodies } from "../check/body-data.js";
import { type ContextId } from "../base/ids.js";
import { sameTypeId, type TypeId } from "../types/type-rows.js";
import { type DeclarationId, sameDeclarationId } from "../names/declaration.js";
import { type NodeId, type Node } from "../syntax/node.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";

function sameSlot(left: uint32 | null, right: uint32 | null): boolean {
    return left === null ? right === null : right !== null && left === right;
}

export function checkAnnotation(bindings: Bindings, headers: Headers, bodies: Bodies, root: NodeId, end: uint32, context: ContextId,
    slot: uint32 | null, type: TypeId): void {
    if (!sameTypeId(headers.typeAt(root), type)) throw new Error("Wrong annotation type");
    for (let position = root.position; position < end; position += 1) {
        const site = new Id<Node>(position);
        let role = bodies.headerAt(site, context);
        if (role === null) {
            const action = bodies.actionIn(site, context);
            if (action === null) throw new Error("Missing annotation");
            if (action.kind.same(actTypeName)) role = headerTypeName;
            else if (action.kind.same(actStaticArgument)) role = headerStaticArgument;
            else throw new Error("Invalid annotation action");
        }
        if (role.same(headerOriginTerm)) {
            if (!bindings.originTerm(site) || !sameSlot(bodies.parameterAt(site), slot) || headers.typeAt(site) !== null) {
                throw new Error("Crossed origin term");
            }
            continue;
        }
        if (role.same(headerStaticArgument)) {
            const term = headers.typeAt(site);
            if (term === null || !sameSlot(bodies.parameterAt(site), slot)) throw new Error("Missing static term");
            const source = bindings.inputSource(site);
            if (source === null) {
                if (!headers.types().kind(term).same(kindStaticValue)) throw new Error("Missing literal term");
            } else {
                const origin = is<ConstantValue>(source) ? bindings.definition(source.owner)
                    : is<LocalValue>(source) ? source.site : null;
                const domain = headers.types().staticDomain(term);
                const binder = bindings.staticInput(site);
                if (origin === null || domain === null || binder === null
                    || !headers.matchesInputDomain(binder, domain)
                    || !sameTypeId(bodies.actionTypeAt(origin), domain)) throw new Error("Wrong static annotation input");
            }
            continue;
        }
        if (role.same(headerMagnitude)) {
            const parent = headers.typeAt(new Id<Node>(position - 1));
            if (parent === null || !headers.types().kind(parent).same(kindStaticValue)) throw new Error("Unbound literal magnitude");
            continue;
        }
        if (role.same(headerTypeHead) || role.same(headerTypeName)) {
            const owner = bindings.wildcardOwner(site);
            if (owner !== null) {
                const test = bodies.actionIn(owner, context);
                const term = headers.typeAt(site);
                if (!role.same(headerTypeName) || slot !== null || bodies.parameterAt(site) !== null
                    || term === null || !headers.types().kind(term).same(kindWildcard)
                    || test === null || !test.kind.same(actTypeTest) || bindings.hasType(site)) {
                    throw new Error("Crossed wildcard");
                }
                continue;
            }
            if (!bindings.hasType(site) || !sameSlot(bodies.parameterAt(site), slot)) {
                throw new Error("Unbound checked type");
            }
            if (role.same(headerTypeHead)) continue;
        }
        if ((!role.same(headerAnnotation) && !role.same(headerTypeName) && !role.same(headerSignatureName) && !role.same(headerSignatureInput))
            || !sameSlot(bodies.parameterAt(site), slot) || headers.typeAt(site) === null) {
            throw new Error("Missing annotation use");
        }
    }
}

export function checkSignature(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    declaration: DeclarationId, context: ContextId, annotation: NodeId | null, limit: uint32): void {
    const definition = bindings.definition(declaration);
    const signature = headers.callableType(syntax, declaration);
    if (headers.types().parameterCount(signature) !== legacyParameterCount(syntax, definition)) throw new Error("Wrong arity");
    for (let slot: uint32 = 0; slot < legacyParameterCount(syntax, definition); slot += 1) {
        const parameter = legacyParameter(syntax, definition, slot);
        const binding = syntax.child(parameter, 0);
        const type = headers.types().parameterType(signature, slot);
        if (!sameTypeId(headers.typeAt(binding), type) || !sameTypeId(headers.typeAt(parameter), type)
            || !sameSlot(bindings.signaturePosition(declaration, legacyNameId(syntax, binding)), slot)
            || !bodies.hasHeader(parameter, context, headerParameter) || !sameSlot(bodies.parameterAt(parameter), slot)
            || !bodies.hasHeader(binding, context, headerParameterName) || !sameSlot(bodies.parameterAt(binding), slot)) {
            throw new Error("Inconsistent parameter binding");
        }
        const end = slot + 1 === legacyParameterCount(syntax, definition) ? annotation === null ? limit : annotation.position : legacyParameter(syntax, definition, slot + 1).position;
        checkAnnotation(bindings, headers, bodies, syntax.child(parameter, 1), end, context, slot, type);
    }
    if (annotation !== null) checkAnnotation(bindings, headers, bodies, annotation, limit, context, null, headers.resultType(syntax, declaration));
}

export function checkContract(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    context: ContextId, claim: NodeId): DeclarationId | null {
    const head = legacyConstraintHead(syntax, claim);
    if (!bodies.hasHeader(head, context, headerTypeHead)) throw new Error("Missing constraint head");
    const role = bindings.coreType(head);
    if (role !== null && role.isCapability() && head.position === claim.position) return null;
    const binding = bindings.sourceType(head);
    if (binding === null || !legacyKind(syntax, typeSource(binding).site).same(formInterface)) throw new Error("Invalid constraint");
    if (claim.position !== head.position) {
        if (!bodies.hasHeader(claim, context, headerConstraintApplication)) throw new Error("Invalid application");
        for (let index: uint32 = 1; index < syntax.childCount(claim); index += 1) {
            const argument = syntax.child(claim, index);
            const actual = headers.typeAt(argument);
            if (actual === null) throw new Error("Missing constraint argument");
            checkAnnotation(bindings, headers, bodies, argument, syntax.subtreeEnd(argument), context, null, actual);
        }
    }
    return typeSource(binding).owner;
}

export function checkClaims(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    declaration: DeclarationId, context: ContextId, claims: NodeId): void {
    if (!bodies.hasHeader(claims, context, headerImplements)) throw new Error("Missing implementation list");
    for (let slot: uint32 = 0; slot < syntax.childCount(claims); slot += 1) {
        const claim = syntax.child(claims, slot);
        const contract = checkContract(syntax, bindings, headers, bodies, context, claim);
        if (contract === null) continue;
        const owner = contract.position;
        const head = legacyConstraintHead(syntax, claim);
        for (let index = owner + 1; index < bindings.count() && syntax.belongsTo(index, owner); index += 1) {
            const requirement = bindings.declarationAt(index);
            const method = headers.implementation(head, requirement);
            const name = bindings.nameNode(requirement);
            const member = method === null ? null : bindings.instanceMember(declaration, name);
            if (method === null || !sameDeclarationId(member, method)
                || !legacyKind(syntax, bindings.definition(method)).same(formMethod) || legacyRestricted(syntax, bindings.definition(method))) {
                throw new Error("Crossed implementation");
            }
        }
    }
}
