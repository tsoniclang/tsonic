import type { Bindings } from "../binding/scopes.js";
import type { Bodies } from "../check/contexts.js";
import { type ContextId, type DeclarationId, NodeId, sameDeclarationId, sameTypeId, type TypeId } from "../model/ids.js";
import { Error, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";

export function checkAnnotation(bindings: Bindings, headers: Headers, bodies: Bodies, root: NodeId, end: uint32, context: ContextId,
    slot: uint32 | null, type: TypeId): void {
    if (!sameTypeId(headers.typeAt(root), type)) throw new Error("Wrong annotation type");
    for (let position = root.index(); position < end; position += 1) {
        const site = new NodeId(position);
        const role = bodies.useAt(site, context);
        if (role === "OriginTerm") {
            if (!bindings.originTerm(site) || bodies.parameterAt(site) !== slot || headers.typeAt(site) !== null) {
                throw new Error("Crossed origin term");
            }
            continue;
        }
        if (role === "StaticArgument") {
            const term = headers.typeAt(site);
            if (term === null || bodies.parameterAt(site) !== slot) throw new Error("Missing static term");
            const source = bindings.inputSource(site);
            if (source === null) {
                if (headers.types().kind(term) !== "StaticValue") throw new Error("Missing literal term");
            } else {
                const origin = source.kind === "Constant" ? bindings.definition(source.owner)
                    : source.kind === "Local" ? source.declaration : null;
                const domain = headers.types().staticDomain(term);
                const binder = bindings.staticInput(site);
                if (origin === null || domain === null || binder === null
                    || !headers.matchesInputDomain(binder, domain)
                    || !sameTypeId(bodies.actionTypeAt(origin), domain)) throw new Error("Wrong static annotation input");
            }
            continue;
        }
        if (role === "Magnitude") {
            const parent = headers.typeAt(new NodeId(position - 1));
            if (parent === null || headers.types().kind(parent) !== "StaticValue") throw new Error("Unbound literal magnitude");
            continue;
        }
        if (role === "TypeHead" || role === "TypeName") {
            const owner = bindings.wildcardOwner(site);
            if (owner !== null) {
                const term = headers.typeAt(site);
                if (role !== "TypeName" || slot !== null || bodies.parameterAt(site) !== null
                    || term === null || headers.types().kind(term) !== "Wildcard"
                    || bodies.useAt(owner, context) !== "TypeTest" || bindings.typeBinding(site) !== null) {
                    throw new Error("Crossed wildcard");
                }
                continue;
            }
            if (bindings.typeBinding(site) === null || bodies.parameterAt(site) !== slot) {
                throw new Error("Unbound checked type");
            }
            if (role === "TypeHead") continue;
        }
        if ((role !== "Annotation" && role !== "TypeName" && role !== "SignatureName" && role !== "SignatureInput")
            || bodies.parameterAt(site) !== slot || headers.typeAt(site) === null) {
            throw new Error("Missing annotation use");
        }
    }
}

export function checkSignature(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    declaration: DeclarationId, context: ContextId, annotation: NodeId | null, limit: uint32): void {
    const definition = bindings.definition(declaration);
    const signature = headers.callableType(syntax, declaration);
    if (headers.types().parameterCount(signature) !== syntax.parameterCount(definition)) throw new Error("Wrong arity");
    for (let slot: uint32 = 0; slot < syntax.parameterCount(definition); slot += 1) {
        const parameter = syntax.parameter(definition, slot);
        const binding = syntax.child(parameter, 0);
        const type = headers.types().parameterType(signature, slot);
        if (!sameTypeId(headers.typeAt(binding), type) || !sameTypeId(headers.typeAt(parameter), type)
            || bindings.signaturePosition(declaration, syntax.nameId(binding)) !== slot
            || bodies.useAt(parameter, context) !== "Parameter" || bodies.parameterAt(parameter) !== slot
            || bodies.useAt(binding, context) !== "ParameterName" || bodies.parameterAt(binding) !== slot) {
            throw new Error("Inconsistent parameter binding");
        }
        const end = slot + 1 === syntax.parameterCount(definition) ? annotation === null ? limit : annotation.index() : syntax.parameter(definition, slot + 1).index();
        checkAnnotation(bindings, headers, bodies, syntax.child(parameter, 1), end, context, slot, type);
    }
    if (annotation !== null) checkAnnotation(bindings, headers, bodies, annotation, limit, context, null, headers.resultType(syntax, declaration));
}

export function checkContract(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    context: ContextId, claim: NodeId): DeclarationId | null {
    const head = syntax.constraintHead(claim);
    if (bodies.useAt(head, context) !== "TypeHead") throw new Error("Missing constraint head");
    const binding = bindings.typeBinding(head);
    if (binding !== null && binding.kind === "Capability" && head.index() === claim.index()) return null;
    if (binding === null || binding.kind !== "Source" || syntax.kind(binding.site) !== "Interface") throw new Error("Invalid constraint");
    if (claim.index() !== head.index()) {
        if (bodies.useAt(claim, context) !== "ConstraintApplication") throw new Error("Invalid application");
        for (let index: uint32 = 1; index < syntax.childCount(claim); index += 1) {
            const argument = syntax.child(claim, index);
            const actual = headers.typeAt(argument);
            if (actual === null) throw new Error("Missing constraint argument");
            checkAnnotation(bindings, headers, bodies, argument, syntax.subtreeEnd(argument), context, null, actual);
        }
    }
    return binding.owner;
}

export function checkClaims(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    declaration: DeclarationId, context: ContextId, claims: NodeId): void {
    if (bodies.useAt(claims, context) !== "Implements") throw new Error("Missing implementation list");
    for (let slot: uint32 = 0; slot < syntax.childCount(claims); slot += 1) {
        const claim = syntax.child(claims, slot);
        const contract = checkContract(syntax, bindings, headers, bodies, context, claim);
        if (contract === null) continue;
        const owner = contract.index();
        const head = syntax.constraintHead(claim);
        for (let index = owner + 1; index < bindings.count() && syntax.containingDeclaration(index) === owner; index += 1) {
            const requirement = bindings.declarationAt(index);
            const method = headers.implementation(head, requirement);
            const name = bindings.nameNode(requirement);
            const member = method === null ? null : bindings.instanceMember(declaration, name);
            if (method === null || !sameDeclarationId(member, method)
                || syntax.kind(bindings.definition(method)) !== "Method" || syntax.restricted(bindings.definition(method))) {
                throw new Error("Crossed implementation");
            }
        }
    }
}
