import { rowAt, rowCount } from "../platform/list.js";
import { resourceMember } from "./resources.js";
import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, type NodeId, sameDeclarationId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { PairIndex } from "../platform/pair-index.js";
import { Methods } from "./selection.js";
import type { mut, uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { ResultAccess } from "../types/origins.js";
import { supportsCopy } from "../types/relations.js";
import type { Initialization } from "./initialization.js";
import type { BodyBuilder } from "./contexts.js";
import { type ResourceTarget, type PayloadSelection, EvaluationAction, FieldAction, FieldSelection, MethodSelection, selectedSignature } from "./operations.js";

export function receiver(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: Headers, node: NodeId,
    selected: boolean, owned: boolean, writes: mut<Initialization>, trial: boolean, reports: mut<Reports>): EvaluationAction | null {
    const parent = bindings.parent(owner);
    const form = syntax.kind(bindings.definition(owner));
    if (parent === null || (form !== "Method" && !(trial && form === "Constructor") && (writes.owner === null || !selected))) {
        reports.report(Finding.member("FIELD03", syntax.span(node), null));
        return null;
    }
    const type = headers.declaredType(parent);
    if (!trial && form === "Method" && headers.receiverAccess(owner) === "Owned") {
        const definition = bindings.definition(owner);
        if (!writes.readableLocal(definition, true)) {
            reports.report(Finding.local("LOCAL01", syntax.span(node), syntax.span(syntax.receiver(definition) ?? definition)));
            return null;
        }
        if (!selected && writes.live() && writes.holes.first() !== null
            && !writes.holes.available(writes.places().root(definition, type, null), false, syntax.span(node), reports)) return null;
    }
    if (!trial && owned && !supportsCopy(headers.types(), type, "ImplicitlyCopyable", reports, syntax.span(node))) {
        if (!reports.stopped()) reports.report(Finding.mismatch("BODY04", syntax.span(node),
            syntax.span(bindings.nameNode(parent)), "ImplicitlyCopyable", headers.types().kind(type)));
        return null;
    }
    return new EvaluationAction(owned ? "ReceiverCopy" : "Receiver", type);
}

export function writable(syntax: Syntax, bindings: Bindings, headers: Headers, caller: DeclarationId,
    builder: BodyBuilder, site: NodeId): boolean {
    let node = builder.delivered(syntax, site);
    while (true) {
        const base = builder.action(node);
        if (base !== null && (base.kind === "PayloadRead" || base.kind === "PayloadPlace")) return base.guard !== null;
        if (base !== null && base.kind === "Receiver") {
            return syntax.kind(bindings.definition(caller)) === "Constructor" || headers.receiverAccess(caller) !== "Read";
        }
        if (base !== null && (base.kind === "ParameterRead" || base.kind === "ParameterPlace")) {
            return headers.types().parameterAccess(headers.callableType(caller), base.parameter) !== "ReadArgument";
        }
        if (base !== null && (base.kind === "LocalRead" || base.kind === "LocalPlace")) {
            const binding = builder.action(base.local);
            return binding !== null && binding.kind === "ArrowParameter" ? binding.access !== "ReadArgument" : syntax.kind(base.local) !== "Const" && base.access !== "Read";
        }
        const signature = base === null ? null : selectedSignature(base);
        if (signature !== null) return headers.types().resultBinding(signature).access === "Mut";
        if (base !== null && (base.kind === "IndexRead" || base.kind === "IndexPlace")) {
            node = builder.delivered(syntax, syntax.child(node, 0));
            continue;
        }
        if ((base === null || (base.kind !== "FieldRead" && base.kind !== "FieldPlace"))
            || syntax.readonlyField(bindings.definition(base.field))
            || headers.loanAccess(bindings, syntax.fieldType(bindings.definition(base.field))) === "Read") return false;
        node = builder.delivered(syntax, syntax.child(node, 0));
    }
}

function requirements(syntax: Syntax, bindings: Bindings, headers: Headers, node: NodeId,
    type: TypeId, builder: mut<BodyBuilder>, reports: mut<Reports>): Methods | null {
    const group = headers.conformance.contracts.forType(type);
    if (group === null) return null;
    const name = syntax.child(node, 1);
    const site = syntax.span(name);
    if (!reports.admitWork("candidate", rowCount(group), site)) return null;
    let fixed: PairIndex | null = null;
    let methods: Methods | null = null;
    for (let index: uint32 = 0; index < rowCount(group); index += 1) {
        const claim = rowAt(group, index);
        const member = bindings.member(claim.environment.owner, name, "Instance");
        if (member === null) continue;
        const signature = headers.conformance.requirements.lookup(claim.head.index(), member.index());
        if (signature === null) {
            builder.preparation.requireWitness(claim, member, name);
            return null;
        }
        if (rowCount(group) > 1 && syntax.typeParameterCount(syntax.definition(member.index())) === 0) {
            if (fixed === null) fixed = new PairIndex();
            if (fixed.insert(member.index(), signature, 0) !== null) continue;
        }
        const selection = new MethodSelection("MethodTarget", new TypeId(signature), member,
            syntax.child(node, 0), headers.receiverAccess(member), claim.head, null);
        if (methods === null) methods = new Methods(selection);
        else methods.append(selection);
    }
    return methods;
}

export function selectMember(syntax: Syntax, bindings: Bindings, caller: DeclarationId, headers: Headers,
    node: NodeId, builder: mut<BodyBuilder>, writes: mut<Initialization>, destination: "Write" | "Update" | null,
    invoked: boolean, selected: boolean, owned: boolean, reports: mut<Reports>): FieldSelection | Methods | ResourceTarget | PayloadSelection | null {
    const initialization = writes.owner === null ? null : writes;
    const subject = builder.delivered(syntax, syntax.child(node, 0));
    const base = builder.action(subject);
    if (base === null) return null;
    const name = syntax.child(node, 1);
    const types = headers.types();
    const kind = types.kind(base.type);
    if (kind === "Shared" || kind === "Weak" || kind === "Mutex" || kind === "Atomic" || kind === "Guard") {
        return resourceMember(syntax, types, bindings.definition(caller), node, base, builder, writes, destination, invoked, owned, reports);
    }
    if (invoked && types.kind(base.type) === "Variable" && writes.live() && writes.holes.first() !== null) {
        const receiver = writes.locate(syntax, bindings.definition(caller), base);
        if (receiver !== null && !writes.holes.available(receiver, false, syntax.span(node), reports)) return null;
    }
    if (types.kind(base.type) === "Variable") {
        const methods = requirements(syntax, bindings, headers, node, base.type, builder, reports);
        if (reports.stopped() || builder.preparation.pending()) return null;
        if (methods !== null) {
            if (invoked) return methods;
            reports.report(Finding.unselected(syntax.span(name), syntax.span(bindings.nameNode(methods.at(0)))));
            return null;
        }
    }
    const shared = base.kind === "ClassQualifier";
    const owner = shared ? base.declaration : kind === "Nominal" || kind === "Interface" ? types.nominalOwner(base.type) : null;
    const member = owner === null ? null : bindings.member(owner, name, shared ? "Static" : "Instance");
    if (owner === null || member === null) {
        reports.report(Finding.member("FIELD04", syntax.span(name), owner === null ? null : syntax.span(bindings.nameNode(owner))));
        return null;
    }
    const related = syntax.span(bindings.nameNode(member));
    if (bindings.hasDecorator(member, "DropDecorator")) {
        reports.report(Finding.release("DROP02", syntax.span(name), related));
        return null;
    }
    if (syntax.restricted(bindings.definition(member)) && !sameDeclarationId(bindings.parent(caller), owner)) {
        reports.report(Finding.member("FIELD02", syntax.span(name), related));
        return null;
    }
    if (!builder.preparation.requireHeader(syntax, headers.inputs.pending(member), name, reports)) return null;
    if (!headers.resolved(member)) return null;
    const declaration = bindings.definition(member);
    const type = shared ? headers.declaredType(member)
        : builder.substitutions.member(types, base.type, headers.declaredType(member), reports, syntax.span(name));
    if (type === null) return null;
    if (syntax.kind(declaration) !== "Field") {
        if (!invoked) {
            reports.report(Finding.unselected(syntax.span(name), related));
            return null;
        }
        if (base.kind === "Receiver" && initialization !== null && !initialization.readableReceiver()) {
            reports.report(Finding.member("FIELD03", syntax.span(node), related));
            return null;
        }
        if (writes.live() && writes.holes.first() !== null) {
            const path = writes.locate(syntax, bindings.definition(caller), base);
            if (path !== null && !writes.holes.available(path, false, syntax.span(node), reports)) return null;
        }
        const receiver = syntax.child(node, 0);
        const access = shared ? "Static" : headers.receiverAccess(member);
        return new Methods(new MethodSelection("MethodTarget", type, member, receiver, access, null, null));
    }
    const root = writes.projectionBase(syntax, bindings.definition(caller), types, subject, base);
    const place = root === null ? null : writes.places().project(root, member, type);
    if (place !== null && !selected && destination !== "Write" && writes.live()
        && !writes.holes.available(place, false, syntax.span(node), reports)) return null;
    const view = place === null || destination === "Write" ? type : writes.view(place);
    let installation: ResultAccess = "Value";
    if (destination !== null) {
        const state = base.kind === "Receiver" && initialization !== null ? initialization.field(member) : "Ready";
        const access = headers.loanAccess(bindings, syntax.fieldType(declaration));
        if (destination === "Write" && state === "Empty") installation = access;
        if (!builder.preparation.trial() && destination === "Write" && state === "Partial" && access !== "Value") {
            reports.report(Finding.access("LOAN01", syntax.span(node), related));
            return null;
        }
        if (base.kind === "Receiver" && initialization !== null && destination === "Update" && !initialization.readableField(member)) {
            reports.report(Finding.member("FIELD05", syntax.span(name), related));
            return null;
        }
        if (!builder.preparation.trial() && (state !== "Empty" || destination === "Update")
            && (syntax.readonlyField(declaration) || access === "Read"
                || !writable(syntax, bindings, headers, caller, builder, syntax.child(node, 0)))) {
            reports.report(Finding.member("FIELD06", syntax.span(node), related));
            return null;
        }
    } else if (base.kind === "Receiver" && initialization !== null && !initialization.readableField(member)) {
        reports.report(Finding.member("FIELD05", syntax.span(name), related));
        return null;
    } else if (!builder.preparation.trial() && owned && !supportsCopy(types, view, "ImplicitlyCopyable", reports, syntax.span(node))) {
        if (!reports.stopped()) {
            reports.report(Finding.mismatch("BODY04", syntax.span(node), related, "ImplicitlyCopyable", types.kind(view)));
        }
        return null;
    }
    builder.decide(name, new FieldAction("FieldName", type, member));
    return new FieldSelection(destination !== null ? "FieldPlace" : owned ? "FieldCopy" : "FieldRead", view, member, type, place, installation);
}

export function assignProjection(syntax: Syntax, bindings: Bindings, headers: Headers, node: NodeId, builder: mut<BodyBuilder>,
    writes: mut<Initialization>, reports: mut<Reports>): FieldAction | EvaluationAction | null {
    const left = syntax.child(node, 0);
    const projection = syntax.ungroup(left);
    const place = builder.action(projection);
    if (place === null) return null;
    if (place.kind !== "FieldPlace" && place.kind !== "PayloadPlace" && place.kind !== "IndexPlace") {
        reports.report(Finding.member("FIELD06", syntax.span(left), null));
        return null;
    }
    const base = syntax.ungroup(syntax.child(projection, 0));
    const field = place.kind === "FieldPlace" ? place.field : null;
    const related = syntax.span(field === null ? base : bindings.nameNode(field));
    const right = syntax.child(node, 1);
    const value = builder.action(right);
    if (value === null) return null;
    const types = headers.types();
    const access = place.kind === "FieldPlace" ? place.installation : "Value";
    if (!builder.fit(syntax, right, place.type, value.type, access, reports)) {
        if (!reports.stopped()) {
            reports.report(Finding.mismatch("BODY02", syntax.span(right), related, types.kind(place.type), types.kind(value.type)));
        }
        return null;
    }
    if (!writes.invalidateAssignment(place.place, syntax.span(node), reports)) return null;
    if (place.kind === "PayloadPlace") return new EvaluationAction("ReplacePayload", types.primitive("Void"));
    if (field === null) return new EvaluationAction("ReplaceIndex", types.primitive("Void"));
    const receiver = writes.owner === null ? null : builder.action(base);
    const state = receiver !== null && receiver.kind === "Receiver" ? writes.installField(field)
        : writes.refill(place.place, syntax.span(left), reports);
    if (state === null) return null;
    const action = state === "Empty" ? "InitializeField" : state === "Partial" ? "ConditionalFieldWrite" : "ReplaceField";
    return new FieldAction(action, types.primitive("Void"), field);
}
