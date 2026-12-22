import { legacyIsGenerator, legacyIsTemplate, legacyKind, legacyUngroup, formParameter } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargeSpecialization } from "../diagnostics/dimensions.js";
import { issueFINISH02 } from "../diagnostics/codes.js";
import { kindInterface } from "../types/domains.js";
import { actArithmetic, actCoalesce, actCompound, actComptime, actConstruct, actExternalCall, actFieldCopy,
    actFieldPlace, actFieldRead, actFixedArrayElements, actFixedArrayZero, actIndexCopy, actIndexPlace, actIndexRead,
    actLocalCopy, actLocalPlace, actLocalRead, actMethodCall, actOperatorCall, actOperatorUpdate, actParameterCopy,
    actParameterPlace, actParameterRead, actPayloadCopy, actPayloadPlace, actPayloadRead, actResourceBuild,
    actSourceCall, actStaticRead, actTypeTest } from "./action-kinds.js";
import { checkDetachedStorage } from "./retention.js";
import type { Application, Expansion } from "./preparation.js";
import { shift } from "../syntax/operators.js";
import type { Bindings } from "../names/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type InstanceId } from "../base/ids.js";
import { type TypeId, type TypeRow } from "../types/type-rows.js";
import { type NodeId, type Node } from "../syntax/node.js";
import type { InterfaceSupply } from "./interfaces.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";

import { partition } from "../types/patterns.js";
import type { BodyBuilder } from "./contexts.js";
import { Destination } from "./instances.js";
import { checkArrayShape } from "./collections.js";
import { selectedSignature, selectedTypeArguments, sourceDeclaration } from "./call-targets.js";
import { checkConstruction } from "./release.js";
import { ReleaseSlot } from "./release-profile.js";
import { requestInstance, linkInterface } from "./witnesses.js";

function implementation(headers: mut<Headers>, builder: mut<BodyBuilder>, specialization: InstanceId, bound: NodeId,
    requirement: DeclarationId, receiver: TypeId, reports: mut<Reports>, site: Span, node: NodeId): DeclarationId | null {
    const template = headers.declaredType(builder.bindings.syntax(), headers.types().nominalOwner(receiver));
    const required = headers.contracts.atHead(bound);
    const caller = builder.output.instances.request(specialization);
    const offered = headers.resolveClaim(builder.substitutions, template, receiver, required,
        caller.enclosing, caller.environment, reports, site);
    if (offered === null) return null;
    const chosen = headers.implementation(offered, requirement);
    if (chosen === null) {
        builder.preparation.requireWitness(offered, requirement, node);
        return null;
    }
    return chosen;
}

function link(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, specialization: InstanceId | null, node: NodeId,
    reports: mut<Reports>): boolean {
    const action = builder.action(node);
    if (action === null) throw new Error("Missing invocation");
    const selected = sourceDeclaration(builder.output.ops, action);
    if (selected === null) return true;
    const bound = action.kind.same(actMethodCall) ? builder.output.ops.methodCall.get(action).target.bound : null;
    if (bound === null && !legacyIsTemplate(syntax, selected.position)) return true;
    const site = syntax.span(node);
    if (!reports.admitWork(chargeSpecialization, 1, site)) return false;
    const signature = selectedSignature(builder.output.ops, action);
    if (signature === null) throw new Error("No instance signature");
    const method = action.kind.same(actMethodCall);
    const sourceCall = action.kind.same(actSourceCall);
    const provided = action.kind.same(actConstruct) ? null : selectedTypeArguments(builder.output.ops, action);
    let template: TypeId | null = action.kind.same(actConstruct) ? action.type : null;
    if (action.kind.same(actMethodCall) && builder.output.ops.methodCall.get(action).target.access !== null) {
        const base = builder.action(builder.output.ops.methodCall.get(action).target.base);
        if (base === null) throw new Error("No instance receiver");
        template = base.type;
    }
    if (template !== null && specialization !== null
        && !builder.output.instances.edit(specialization).prepare(headers.editTypes(), builder.substitutions, template, reports, site)) return false;
    const receiver = specialization === null || template === null ? template
        : builder.output.instances.request(specialization).type(headers.types(), template);
    if (receiver !== null && headers.types().kind(receiver).same(kindInterface)) {
        if (!method || !syntax.belongsTo(selected.position, headers.types().nominalOwner(receiver).position)) {
            throw new Error("Crossed interface requirement");
        }
        return true;
    }
    const expected = specialization === null ? signature : builder.output.instances.request(specialization).type(headers.types(), signature);
    let declaration = selected;
    if (bound !== null) {
        if (specialization === null || receiver === null) throw new Error("Requirement outside a template");
        const actual = implementation(headers, builder, specialization, bound, selected, receiver, reports, site, node);
        if (actual === null) return false;
        declaration = actual;
    }
    if ((receiver !== null && headers.types().open(receiver)) || headers.types().open(expected)) throw new Error("Unresolved demand");
    let target: Destination | null;
    if (legacyIsTemplate(syntax, declaration.position)) {
        let inputs = provided;
        if (provided !== null) {
            if (!reports.admitWork(chargeSpecialization, provided.count, site)) return false;
            if (specialization !== null) {
                let caller = builder.output.instances.edit(specialization);
                let projected = new IdList<TypeRow>();
                for (let slot: uint32 = 0; slot < provided.count; slot += 1) {
                    const term = headers.types().substitutionArgument(provided, slot);
                    if (!caller.prepare(headers.editTypes(), builder.substitutions, term, reports, site)) return false;
                    projected.append(caller.type(headers.types(), term));
                }
                inputs = headers.editTypes().environment(declaration, projected, null);
            }
        }
        target = requestInstance(headers, builder, declaration, receiver, inputs, expected, reports, site, specialization);
        if (target === null) return false;
    } else {
        if (headers.callableType(syntax, declaration).position !== expected.position) throw new Error("Crossed implementation");
        target = new Destination(declaration, null);
    }
    builder.output.instances.retain(specialization, node, target);
    if (method || sourceCall) {
        const callee = legacyUngroup(syntax, syntax.child(node, 0));
        builder.output.instances.retain(specialization, callee, target);
        if (method) builder.output.instances.retain(specialization, syntax.child(callee, 1), target);
    }
    return true;
}

export function applicationInstance(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>,
    application: Application, reports: mut<Reports>): InstanceId | null {
    if (application.specialization !== null) return application.specialization;
    const active = builder.preparation.current();
    const destination = requestInstance(headers, builder, application.declaration, application.receiver, application.actuals, application.signature,
        reports, syntax.span(application.site), active === null ? null : active.specialization);
    return destination === null ? null : destination.specialization;
}

function linkHooks(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    actual: TypeId, node: NodeId, caller: InstanceId | null, reports: mut<Reports>): boolean {
    const site = syntax.span(node);
    const effects = builder.releases.effects(syntax, bindings, headers, builder.substitutions, actual, node, reports);
    if (effects === null || !reports.admitWork(chargeSpecialization, effects.count, site)) return false;
    for (let hook: uint32 = 0; hook < effects.count; hook += 1) {
        const drop = builder.releases.hook(effects, hook);
        if (!legacyIsTemplate(syntax, drop.hook.position)) continue;
        const signature = headers.callableType(syntax, drop.hook);
        if (requestInstance(headers, builder, drop.hook, drop.receiver, null, signature, reports, site, caller) === null) return false;
    }
    return true;
}

function automaticPayload(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, site: NodeId,
    source: TypeId, head: NodeId, reports: mut<Reports>): boolean {
    const profile = builder.releases.profile(syntax, builder.bindings, headers, builder.substitutions, source, site, reports);
    if (profile === null) return false;
    if (!profile.mandatory) return true;
    reports.report(Finding.plain(issueFINISH02, syntax.span(site), syntax.span(head)));
    return false;
}

function closeSupply(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, caller: InstanceId | null,
    supply: InterfaceSupply, reports: mut<Reports>): boolean {
    if (!linkInterface(syntax, headers, builder, caller, supply, reports)) return false;
    const witness = builder.output.instances.interfaces.witness(caller, supply.site);
    if (!supply.access.owned() || witness === null) return true;
    const source = builder.output.instances.interfaces.table(witness).source;
    const head = builder.output.instances.interfaces.table(witness).head;
    return automaticPayload(syntax, headers, builder, supply.site, source, head, reports)
        && linkHooks(syntax, bindings, headers, builder, source, supply.site, caller, reports);
}

function linkReleases(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    declaration: DeclarationId, specialization: InstanceId | null, reports: mut<Reports>): boolean {
    const inventory = builder.checkedInventory(declaration);
    if (inventory === null) return true;
    const count = builder.scopes(inventory).releaseCount();
    let bindingsChanged = false;
    for (let index: uint32 = 0; index < count; index += 1) {
        const slot = builder.scopes(inventory).releaseAt(index);
        const site = syntax.span(slot.source);
        if (!reports.admitWork(chargeSpecialization, 1, site)) return false;
        let actual = slot.storage;
        if (specialization !== null) {
            let instance = builder.output.instances.edit(specialization);
            if (!instance.prepare(headers.editTypes(), builder.substitutions, slot.storage, reports, site)) return false;
            actual = instance.type(headers.types(), slot.storage);
        }
        if (specialization !== null && headers.types().open(slot.storage)) {
            let instance = builder.output.instances.edit(specialization);
            if (slot.role.binding() && legacyKind(syntax, slot.source).same(formParameter)
                && legacyIsGenerator(syntax, slot.region)
                && !builder.releases.initialClose(syntax, bindings, headers, builder.substitutions, actual, slot.source, instance.site, reports)) return false;
            const terminal = slot.source.position === bindings.definition(declaration).position
                && bindings.hasFinishDecorator(declaration);
            let closed: ReleaseSlot | null;
            if (terminal || slot.duty.guard()) closed = new ReleaseSlot(slot.source, actual, slot.role, slot.duty, slot.region);
            else {
                const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, actual, slot.source, reports);
                if (profile === null) return false;
                closed = profile.duty === null ? null : new ReleaseSlot(slot.source, actual, slot.role, profile.duty, slot.region);
            }
            instance.recordRelease(slot.source, closed);
            if (closed === null && slot.role.binding()) bindingsChanged = true;
            if (closed === null) continue;
        }
        if (!linkHooks(syntax, bindings, headers, builder, actual, slot.source, specialization, reports)) return false;
    }
    return !bindingsChanged || specialization === null
        || builder.projectOrders(inventory, specialization, syntax, reports);
}

export function prepareInstance(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    expansion: mut<Expansion>, reports: mut<Reports>): boolean {
    const id = expansion.specialization;
    const declaration = builder.output.instances.request(id).declaration;
    const end = bindings.extent(declaration);
    if (expansion.cursor === null) {
        const first = bindings.definition(declaration).position;
        if (!reports.admitWork(chargeSpecialization, end - first, builder.output.instances.request(id).site)) return false;
        expansion.cursor = first;
    }
    while (expansion.cursor < end) {
        const node = new Id<Node>(expansion.cursor);
        expansion.cursor += 1;
        const site = syntax.span(node);
        const action = builder.action(node);
        const type = action === null ? headers.typeAt(node) : action.type;
        if (type !== null && !builder.output.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, type, reports, site)) return false;
        if (action === null) continue;
        const supply = builder.output.instances.interfaces.supply(node);
        if (supply !== null && !closeSupply(syntax, bindings, headers, builder, id, supply, reports)) {
            if (builder.preparation.pending()) expansion.cursor = node.position;
            return false;
        }
        if ((action.kind.same(actConstruct) || action.kind.same(actResourceBuild) || action.kind.same(actFixedArrayZero)
            || action.kind.same(actFixedArrayElements)) && headers.types().open(action.type)) {
            const storage = builder.output.instances.request(id).type(headers.types(), action.type);
            if (!checkConstruction(syntax, bindings, headers, builder, storage, node, reports)) return false;
        }
        const signature = selectedSignature(builder.output.ops, action);
        if (signature !== null && !builder.output.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, signature, reports, site)) return false;
        if (!checkDetachedStorage(syntax, bindings, headers, builder, id, node, signature, reports)) return false;
        if (action.kind.same(actExternalCall)) {
            if (syntax.external(headers.external.selected(syntax, builder.output.ops.externalCall.get(action).target.declaration)).effects.unsafe) expansion.counts.append(node);
        } else if (action.kind.same(actFixedArrayZero) || action.kind.same(actFixedArrayElements)) {
            const types = headers.types();
            if (types.open(types.extent(action.type))) {
                const extent = types.extent(builder.output.instances.request(id).type(types, action.type));
                if (!checkArrayShape(types, extent, builder.output.ops.array.get(action).requiredExtent, syntax.span(node), builder.output.instances.request(id).site, reports)) return false;
            }
        } else if (action.kind.same(actStaticRead)) {
            if (!builder.output.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, builder.output.ops.staticRead.get(action).variable, reports, site)) return false;
        } else if (action.kind.same(actComptime)) {
            expansion.requests.append(node);
        } else if (action.kind.same(actArithmetic) || action.kind.same(actCompound)) {
            if (shift(builder.output.ops.arithmetic.get(action).operator)) expansion.counts.append(node);
        } else if (action.kind.same(actIndexRead) || action.kind.same(actIndexCopy) || action.kind.same(actIndexPlace)) {
            if (!builder.output.ops.index.get(action).bounded) expansion.counts.append(node);
            if (!builder.output.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, builder.output.ops.index.get(action).storage, reports, site)) return false;
        } else if (action.kind.same(actLocalRead) || action.kind.same(actLocalCopy) || action.kind.same(actLocalPlace)
            || action.kind.same(actPayloadRead) || action.kind.same(actPayloadCopy) || action.kind.same(actPayloadPlace)
            || action.kind.same(actFieldRead) || action.kind.same(actFieldCopy) || action.kind.same(actFieldPlace)
            || action.kind.same(actParameterRead) || action.kind.same(actParameterCopy) || action.kind.same(actParameterPlace)) {
            if (!builder.output.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, builder.output.ops.storageOf(action), reports, site)) return false;
        } else if (action.kind.same(actCoalesce)) {
            if (!builder.output.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, builder.output.ops.coalesce.get(action).present, reports, site)) return false;
        } else if (action.kind.same(actTypeTest)) {
            if (!builder.output.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, builder.output.ops.test.get(action).target.pattern, reports, site)) return false;
            const subject = headers.types().parameterType(builder.output.instances.request(id).type(headers.types(), builder.output.ops.test.get(action).target.type), 0);
            const pattern = builder.output.instances.request(id).type(headers.types(), builder.output.ops.test.get(action).target.pattern);
            const result = partition(headers.editTypes(), subject, pattern, reports, site);
            if (result === null) return false;
            builder.output.instances.edit(id).recordTest(node, result);
        } else if (action.kind.same(actConstruct) || action.kind.same(actMethodCall) || action.kind.same(actSourceCall)
            || action.kind.same(actOperatorCall) || action.kind.same(actOperatorUpdate)) {
            if (!link(syntax, headers, builder, id, node, reports)) {
                if (builder.preparation.pending()) expansion.cursor = node.position;
                return false;
            }
        }
    }
    const closed = builder.output.instances.request(id);
    if (closed.type(headers.types(), headers.callableType(syntax, declaration)).position !== closed.signature.position) {
        throw new Error("Inconsistent instance signature");
    }
    if (!linkReleases(syntax, bindings, headers, builder, declaration, id, reports)) return false;
    expansion.prepared = true;
    return true;
}

export function linkRoots(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    reports: mut<Reports>): boolean {
    for (let index: uint32 = 0; index < builder.output.instances.interfaces.count(); index += 1) {
        const supply = builder.output.instances.interfaces.at(index);
        if (builder.templateSite(syntax, supply.site)) {
            if (supply.access.owned() && !automaticPayload(syntax, headers, builder, supply.site,
                supply.source, supply.head, reports)) return false;
        } else if (!closeSupply(syntax, bindings, headers, builder, null, supply, reports)) return false;
    }
    for (let position: uint32 = 0; position < builder.roots.count(); position += 1) {
        const node = builder.roots.at(position);
        if (!link(syntax, headers, builder, null, node, reports)) return false;
    }
    for (let index: uint32 = 0; index < builder.releaseRootCount(); index += 1) {
        const declaration = builder.releaseRoot(index);
        if (!linkReleases(syntax, bindings, headers, builder, declaration, null, reports)) return false;
    }
    return true;
}
