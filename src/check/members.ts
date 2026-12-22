import { legacyFieldType, legacyKind, legacyReadonlyField, legacyReceiver, legacyRestricted,
    legacyTypeParameterCount, legacyUngroup, formConst, formConstructor, formField, formMethod } from "../syntax/legacy.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { issueBODY02, issueBODY04, issueBODY05, issueDROP02, issueFIELD02, issueFIELD03, issueFIELD04,
    issueFIELD05, issueFIELD06, issueLOAN01, issueLOCAL01 } from "../diagnostics/codes.js";
import { kindAtomic, kindGuard, kindInterface, kindMutex, kindNominal, kindShared, kindVariable, kindVoid, kindWeak } from "../model/type-kinds.js";
import { typeName } from "../model/type-names.js";
import { implicitCopy } from "../model/core.js";
import { actArrowParameter, actClassQualifier, actConditionalFieldWrite, actFieldCopy, actFieldName, actFieldPlace,
    actFieldRead, actIndexPlace, actIndexRead, actInitializeField, actLocalPlace, actLocalRead, actMethodTarget,
    actOperationName, actParameterPlace, actParameterRead, actPayloadName, actPayloadPlace, actPayloadRead,
    actReceiver, actReceiverCopy, actReplaceField, actReplaceIndex, actReplacePayload, actResourceTarget } from "./action-kinds.js";
import type { Visit } from "./expressions.js";
import type { ExpressionPosition } from "./position.js";
import { resourceMember } from "./resources.js";
import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, sameDeclarationId } from "../names/declaration.js";
import { type TypeId } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { PairIndex } from "../base/pair-index.js";
import { Candidates } from "./selection.js";
import { move, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { valueMode, type ResultMode } from "../types/origins.js";
import { supportsCopy } from "../types/relations.js";
import type { Initialization } from "./initialization.js";
import type { BodyBuilder } from "./contexts.js";
import type { Action } from "./action-columns.js";
import { evaluation, MethodSelection } from "./call-actions.js";
import { selectedSignature } from "./call-targets.js";

export function receiver(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: Headers, node: NodeId,
    position: ExpressionPosition, owned: boolean, writes: mut<Initialization>, trial: boolean, reports: mut<Reports>): Action | null {
    const parent = bindings.parent(owner);
    const form = legacyKind(syntax, bindings.definition(owner));
    if (parent === null || (!form.same(formMethod) && !(trial && form.same(formConstructor)) && (writes.owner === null || !position.receiver()))) {
        reports.report(Finding.plain(issueFIELD03, syntax.span(node), null));
        return null;
    }
    const type = headers.declaredType(syntax, parent);
    if (!trial && form.same(formMethod) && headers.receiverAccess(syntax, owner).owned()) {
        const definition = bindings.definition(owner);
        if (!writes.readableLocal(definition, true)) {
            reports.report(Finding.plain(issueLOCAL01,
                syntax.span(node), syntax.span(legacyReceiver(syntax, definition) ?? definition)));
            return null;
        }
        if (!position.receiver() && !writes.availableRoot(definition, type, syntax.span(node), reports)) return null;
    }
    if (!trial && owned && !supportsCopy(headers.types(), type, implicitCopy, reports, syntax.span(node))) {
        if (!reports.stopped()) reports.report(Finding.difference(issueBODY04, syntax.span(node),
            syntax.span(bindings.nameNode(parent)), "ImplicitlyCopyable", typeName(headers.types().kind(type))));
        return null;
    }
    return evaluation(owned ? actReceiverCopy : actReceiver, type);
}

export function writable(syntax: Syntax, bindings: Bindings, headers: Headers, caller: DeclarationId,
    builder: BodyBuilder, site: NodeId): boolean {
    let node = builder.delivered(syntax, site);
    while (true) {
        const base = builder.action(node);
        if (base !== null && (base.kind.same(actPayloadRead) || base.kind.same(actPayloadPlace))) return builder.output.ops.payload.get(base).guard !== null;
        if (base !== null && base.kind.same(actReceiver)) {
            return legacyKind(syntax, bindings.definition(caller)).same(formConstructor) || !headers.receiverAccess(syntax, caller).read();
        }
        if (base !== null && (base.kind.same(actParameterRead) || base.kind.same(actParameterPlace))) {
            return !headers.types().parameterAccess(headers.callableType(syntax, caller), builder.output.ops.parameter.get(base).parameter).read();
        }
        if (base !== null && (base.kind.same(actLocalRead) || base.kind.same(actLocalPlace))) {
            const binding = builder.action(builder.output.ops.local.get(base).local);
            return binding !== null && binding.kind.same(actArrowParameter) ? !builder.output.ops.arrow.get(binding).access.read()
                : !legacyKind(syntax, builder.output.ops.local.get(base).local).same(formConst) && !builder.output.ops.local.get(base).access.read();
        }
        const signature = base === null ? null : selectedSignature(builder.output.ops, base);
        if (signature !== null) return headers.types().resultBinding(signature).access.mutable();
        if (base !== null && (base.kind.same(actIndexRead) || base.kind.same(actIndexPlace))) {
            node = builder.delivered(syntax, syntax.child(node, 0));
            continue;
        }
        if ((base === null || (!base.kind.same(actFieldRead) && !base.kind.same(actFieldPlace)))
            || legacyReadonlyField(syntax, bindings.definition(builder.output.ops.field.get(base).field))
            || headers.loanAccess(bindings, legacyFieldType(syntax, bindings.definition(builder.output.ops.field.get(base).field))).read()) return false;
        node = builder.delivered(syntax, syntax.child(node, 0));
    }
}

function requirements(syntax: Syntax, bindings: Bindings, headers: Headers, node: NodeId,
    type: TypeId, builder: mut<BodyBuilder>, reports: mut<Reports>): Candidates | null {
    const position = headers.contracts.groupIndex(type);
    if (position === null) return null;
    const group = headers.contracts.group(position);
    const name = syntax.child(node, 1);
    const site = syntax.span(name);
    if (!reports.admitWork(chargeCandidate, group.count(), site)) return null;
    let fixed: PairIndex | null = null;
    let methods: Candidates | null = null;
    for (let index: uint32 = 0; index < group.count(); index += 1) {
        const claim = headers.contracts.inGroup(group, index);
        const member = bindings.instanceMember(claim.environment.owner, name);
        if (member === null) continue;
        const signature = headers.requirementType(claim.head, member);
        if (signature === null) {
            builder.preparation.requireWitness(claim.head, member, name);
            return null;
        }
        if (group.count() > 1 && legacyTypeParameterCount(syntax, syntax.definition(member.position)) === 0) {
            if (fixed === null) fixed = new PairIndex();
            if (fixed.insert(member.position, signature.position, 0) !== null) continue;
        }
        const selection = new MethodSelection(actMethodTarget, signature, member,
            syntax.child(node, 0), headers.receiverAccess(syntax, member), claim.head, null);
        if (methods === null) methods = Candidates.methods(selection);
        else methods.append(selection);
    }
    return move(methods);
}

export function selectMember(syntax: Syntax, bindings: Bindings, caller: DeclarationId, headers: mut<Headers>,
    node: NodeId, builder: mut<BodyBuilder>, writes: mut<Initialization>, visit: mut<Visit>,
    reports: mut<Reports>): Action | null {
    const position = visit.position;
    const owned = visit.resultPosition;
    const constructing = writes.owner !== null;
    const subject = builder.delivered(syntax, syntax.child(node, 0));
    const base = builder.action(subject);
    if (base === null) return null;
    const name = syntax.child(node, 1);
    const kind = headers.types().kind(base.type);
    if (kind.same(kindShared) || kind.same(kindWeak) || kind.same(kindMutex) || kind.same(kindAtomic) || kind.same(kindGuard)) {
        const trial = builder.preparation.trial();
        const selected = resourceMember(builder, syntax, headers.editTypes(), bindings.definition(caller), node, base, subject,
            trial, writes, position, owned, reports);
        if (selected === null) return null;
        const memberName = selected.kind.same(actResourceTarget) ? evaluation(actOperationName, selected.type)
            : evaluation(actPayloadName, builder.output.ops.payload.get(selected).storage);
        builder.decide(name, memberName);
        return selected;
    }
    if (kind.same(kindVariable)) {
        if (position.callee() && writes.live() && writes.holes().first() !== null) {
            const receiver = writes.locate(builder.output.ops, syntax, bindings.definition(caller), base);
            if (receiver !== null && !writes.available(receiver, false, syntax.span(node), reports)) return null;
        }
        const subjectType = base.type;
        const methods = requirements(syntax, bindings, headers, node, subjectType, builder, reports);
        if (reports.stopped() || builder.preparation.pending()) return null;
        if (methods === null) reports.report(Finding.plain(issueFIELD04, syntax.span(name), null));
        else if (position.callee()) visit.selectMethods(move(methods));
        else reports.report(Finding.expected(issueBODY05, syntax.span(name),
            syntax.span(bindings.nameNode(methods.at(bindings, 0))), "Callable"));
        return null;
    }
    const shared = base.kind.same(actClassQualifier);
    const owner = shared ? builder.output.ops.qualifier.get(base).declaration : kind.same(kindNominal) || kind.same(kindInterface) ? headers.types().nominalOwner(base.type) : null;
    const member = owner === null ? null : shared ? bindings.staticMember(owner, name) : bindings.instanceMember(owner, name);
    if (owner === null || member === null) {
        reports.report(Finding.plain(issueFIELD04,
            syntax.span(name), owner === null ? null : syntax.span(bindings.nameNode(owner))));
        return null;
    }
    const related = syntax.span(bindings.nameNode(member));
    if (bindings.hasDropDecorator(member)) {
        reports.report(Finding.plain(issueDROP02, syntax.span(name), related));
        return null;
    }
    if (legacyRestricted(syntax, bindings.definition(member)) && !sameDeclarationId(bindings.parent(caller), owner)) {
        reports.report(Finding.plain(issueFIELD02, syntax.span(name), related));
        return null;
    }
    if (!builder.preparation.requireHeader(syntax, headers.inputs, member, name, reports)) return null;
    if (!headers.resolved(syntax, member)) return null;
    const declaration = bindings.definition(member);
    const declared = headers.declaredType(syntax, member);
    const type = shared ? declared : builder.substitutions.member(headers.editTypes(), base.type, declared, reports, syntax.span(name));
    if (type === null) return null;
    if (!legacyKind(syntax, declaration).same(formField)) {
        if (!position.callee()) {
            reports.report(Finding.expected(issueBODY05, syntax.span(name), related, "Callable"));
            return null;
        }
        if (base.kind.same(actReceiver) && constructing && !writes.readableReceiver()) {
            reports.report(Finding.plain(issueFIELD03, syntax.span(node), related));
            return null;
        }
        if (writes.live() && writes.holes().first() !== null) {
            const path = writes.locate(builder.output.ops, syntax, bindings.definition(caller), base);
            if (path !== null && !writes.available(path, false, syntax.span(node), reports)) return null;
        }
        const receiver = syntax.child(node, 0);
        const access = shared ? null : headers.receiverAccess(syntax, member);
        visit.selectMethods(Candidates.methods(new MethodSelection(actMethodTarget, type, member, receiver, access, null, null)));
        return null;
    }
    const root = writes.projectionBase(builder.output.ops, syntax, bindings.definition(caller), headers.types(), subject, base);
    const place = root === null ? null : writes.places().project(root, member, type);
    if (place !== null && !position.receiver() && !position.write() && writes.live()
        && !writes.available(place, false, syntax.span(node), reports)) return null;
    const view = place === null || position.write() ? type : writes.view(place);
    let installation: ResultMode = valueMode;
    if (position.destination()) {
        const state = base.kind.same(actReceiver) && constructing ? writes.field(member) : null;
        const access = headers.loanAccess(bindings, legacyFieldType(syntax, declaration));
        if (position.write() && state !== null && state.empty()) installation = access;
        if (!builder.preparation.trial() && position.write() && state !== null && state.partial() && !access.value()) {
            reports.report(Finding.plain(issueLOAN01, syntax.span(node), related));
            return null;
        }
        if (base.kind.same(actReceiver) && constructing && position.update() && !writes.readableField(member)) {
            reports.report(Finding.plain(issueFIELD05, syntax.span(name), related));
            return null;
        }
        if (!builder.preparation.trial() && (state === null || !state.empty() || position.update())
            && (legacyReadonlyField(syntax, declaration) || access.read()
                || !writable(syntax, bindings, headers, caller, builder, syntax.child(node, 0)))) {
            reports.report(Finding.plain(issueFIELD06, syntax.span(node), related));
            return null;
        }
    } else if (base.kind.same(actReceiver) && constructing && !writes.readableField(member)) {
        reports.report(Finding.plain(issueFIELD05, syntax.span(name), related));
        return null;
    } else if (!builder.preparation.trial() && owned && !supportsCopy(headers.types(), view, implicitCopy, reports, syntax.span(node))) {
        if (!reports.stopped()) {
            reports.report(Finding.difference(issueBODY04, syntax.span(node),
                related, "ImplicitlyCopyable", typeName(headers.types().kind(view))));
        }
        return null;
    }
    const fieldName = builder.output.ops.addFieldAction(actFieldName, type, member);
    builder.decide(name, fieldName);
    return builder.output.ops.addFieldSelection(position.destination() ? actFieldPlace : owned ? actFieldCopy : actFieldRead, view, member, type, place, installation);
}

export function assignProjection(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, node: NodeId, builder: mut<BodyBuilder>,
    writes: mut<Initialization>, reports: mut<Reports>): Action | null {
    const left = syntax.child(node, 0);
    const projection = legacyUngroup(syntax, left);
    const place = builder.action(projection);
    if (place === null) return null;
    if (!place.kind.same(actFieldPlace) && !place.kind.same(actPayloadPlace) && !place.kind.same(actIndexPlace)) {
        reports.report(Finding.plain(issueFIELD06, syntax.span(left), null));
        return null;
    }
    const base = legacyUngroup(syntax, syntax.child(projection, 0));
    const field = place.kind.same(actFieldPlace) ? builder.output.ops.field.get(place).field : null;
    const related = syntax.span(field === null ? base : bindings.nameNode(field));
    const right = syntax.child(node, 1);
    const value = builder.actionType(right);
    if (value === null) return null;
    const access = place.kind.same(actFieldPlace) ? builder.output.ops.field.get(place).installation : valueMode;
    const destination = place.type;
    const location = builder.output.ops.placeOf(place);
    const payload = place.kind.same(actPayloadPlace);
    if (!builder.fit(syntax, headers, right, destination, value, access, reports)) {
        if (!reports.stopped()) {
            reports.report(Finding.difference(issueBODY02, syntax.span(right),
                related, typeName(headers.types().kind(destination)), typeName(headers.types().kind(value))));
        }
        return null;
    }
    if (!writes.invalidateAssignment(location, syntax.span(node), reports)) return null;
    if (payload) return evaluation(actReplacePayload, headers.editTypes().primitive(kindVoid));
    if (field === null) return evaluation(actReplaceIndex, headers.editTypes().primitive(kindVoid));
    const receiver = writes.owner === null ? null : builder.action(base);
    const state = receiver !== null && receiver.kind.same(actReceiver) ? writes.installField(field)
        : writes.refill(location, syntax.span(left), reports);
    if (state === null) return null;
    const action = state.empty() ? actInitializeField : state.partial() ? actConditionalFieldWrite : actReplaceField;
    return builder.output.ops.addFieldAction(action, headers.editTypes().primitive(kindVoid), field);
}
