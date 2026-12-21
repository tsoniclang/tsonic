import { checkDetachedStorage } from "./retention.js";
import type { Application, Expansion } from "./preparation.js";
import { shift } from "../model/operators.js";
import type { Bindings } from "../binding/scopes.js";
import { DeclarationId, type InstanceId, NodeId, type TypeId } from "../model/ids.js";
import { type InterfaceSupply, WitnessSlot } from "./interfaces.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { type Environment, TypeList } from "../types/formation.js";
import { partition } from "../types/patterns.js";
import type { BodyBuilder } from "./contexts.js";
import { Destination, type Instance } from "./instances.js";
import { checkArrayShape } from "./collections.js";
import { type Action, selectedSignature } from "./operations.js";
import { checkConstruction, ReleaseSlot } from "./release.js";

function request(headers: mut<Headers>, builder: mut<BodyBuilder>, declaration: DeclarationId, receiver: TypeId | null,
    actuals: Environment | null, signature: TypeId, reports: mut<Reports>, site: Span, caller: InstanceId | null): Destination | null {
    if (actuals !== null && (actuals.owner.index() !== declaration.index() || actuals.self !== null)) {
        throw new Error("Crossed instance arguments");
    }
    const domain = actuals === null ? 0 : actuals.domain;
    const key = receiver === null ? domain : headers.editTypes().extendSequence(domain, receiver);
    const known = builder.instances.find(declaration, key);
    if (known !== null) {
        if (builder.instances.request(known).signature.index() !== signature.index()) throw new Error("Crossed instance signature");
        return new Destination(declaration, known);
    }
    if (!reports.admitInstance(site)) return null;
    const owner = receiver === null ? null : builder.substitutions.receiver(headers.editTypes(), receiver, reports, site);
    if (receiver !== null && owner === null) return null;
    if (actuals !== null && !builder.substitutions.validateInstance(headers.types(), actuals, reports, site)) return null;
    const environment = actuals ?? owner;
    if (environment === null) return null;
    const instance = builder.instances.register(declaration, key, receiver, signature, headers.bodyResult(builder.bindings.syntax(), declaration, signature),
        actuals === null ? null : owner, environment, site, caller);
    return new Destination(declaration, instance);
}

function implementation(headers: mut<Headers>, builder: mut<BodyBuilder>, caller: Instance, bound: NodeId,
    requirement: DeclarationId, receiver: TypeId, reports: mut<Reports>, site: Span, node: NodeId): DeclarationId | null {
    const template = headers.declaredType(builder.bindings.syntax(), headers.types().nominalOwner(receiver));
    const required = headers.contracts.atHead(bound);
    const offered = headers.resolveClaim(builder.substitutions, template, receiver, required,
        caller.enclosing, caller.environment, reports, site);
    if (offered === null) return null;
    const chosen = headers.implementation(offered, requirement);
    if (chosen === null) {
        builder.preparation.requireWitness(offered, requirement, node);
        return null;
    }
    return new DeclarationId(chosen);
}

function link(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, specialization: InstanceId | null, node: NodeId,
    action: Action, reports: mut<Reports>): boolean {
    const method = action.kind === "MethodCall" ? action.target : null;
    const selection = action.kind === "OperatorCall" || action.kind === "OperatorUpdate" ? action
        : action.kind === "SourceCall" ? action.target : method;
    const destination = action.kind === "Construct" ? action.initializer : selection;
    if (destination === null) return true;
    const selected = destination.declaration;
    if ((method === null || method.bound === null) && !syntax.isTemplate(selected.index())) return true;
    const site = syntax.span(node);
    if (!reports.admitWork("specialization", 1, site)) return false;
    const signature = selectedSignature(action);
    if (signature === null) throw new Error("No instance signature");
    let template: TypeId | null = action.kind === "Construct" ? action.type : null;
    if (method !== null && method.access !== "Static") {
        const base = builder.action(method.base);
        if (base === null) throw new Error("No instance receiver");
        template = base.type;
    }
    let caller = specialization === null ? null : builder.instances.edit(specialization);
    if (template !== null && caller !== null && !caller.prepare(headers.editTypes(), builder.substitutions, template, reports, site)) return false;
    const receiver = caller === null || template === null ? template : caller.type(headers.types(), template);
    if (receiver !== null && headers.types().kind(receiver) === "Interface") {
        if (method === null || syntax.containingDeclaration(selected.index()) !== headers.types().nominalOwner(receiver).index()) {
            throw new Error("Crossed interface requirement");
        }
        return true;
    }
    const expected = caller === null ? signature : caller.type(headers.types(), signature);
    let declaration = selected;
    if (method !== null && method.bound !== null) {
        if (caller === null || receiver === null) throw new Error("Requirement outside a template");
        const actual = implementation(headers, builder, caller, method.bound, selected, receiver, reports, site, node);
        if (actual === null) return false;
        declaration = actual;
    }
    if ((receiver !== null && headers.types().open(receiver)) || headers.types().open(expected)) throw new Error("Unresolved demand");
    let target: Destination | null;
    if (syntax.isTemplate(declaration.index())) {
        const provided = selection === null ? null : selection.actuals;
        let inputs = provided;
        if (provided !== null) {
            if (!reports.admitWork("specialization", provided.count, site)) return false;
            if (caller !== null) {
                let projected = new TypeList();
                for (let slot: uint32 = 0; slot < provided.count; slot += 1) {
                    const term = headers.types().substitutionArgument(provided, slot);
                    if (!caller.prepare(headers.editTypes(), builder.substitutions, term, reports, site)) return false;
                    projected.append(caller.type(headers.types(), term));
                }
                inputs = headers.editTypes().environment(declaration, projected, null);
            }
        }
        target = request(headers, builder, declaration, receiver, inputs, expected, reports, site, specialization);
        if (target === null) return false;
    } else {
        if (headers.callableType(syntax, declaration).index() !== expected.index()) throw new Error("Crossed implementation");
        target = new Destination(declaration, null);
    }
    builder.instances.retain(specialization, node, target);
    if (method !== null || action.kind === "SourceCall") {
        const callee = syntax.ungroup(syntax.child(node, 0));
        builder.instances.retain(specialization, callee, target);
        if (method !== null) builder.instances.retain(specialization, syntax.child(callee, 1), target);
    }
    return true;
}

export function applicationInstance(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>,
    application: Application, reports: mut<Reports>): InstanceId | null {
    if (application.specialization !== null) return application.specialization;
    const active = builder.preparation.current();
    const destination = request(headers, builder, application.declaration, application.receiver, application.actuals, application.signature,
        reports, syntax.span(application.site), active === null ? null : active.specialization);
    return destination === null ? null : destination.specialization;
}

function linkHooks(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    actual: TypeId, node: NodeId, caller: InstanceId | null, reports: mut<Reports>): boolean {
    const site = syntax.span(node);
    const effects = builder.releases.effects(syntax, bindings, headers, builder.substitutions, actual, node, reports);
    if (effects === null || !reports.admitWork("specialization", effects.count, site)) return false;
    for (let hook: uint32 = 0; hook < effects.count; hook += 1) {
        const drop = builder.releases.hook(effects, hook);
        if (!syntax.isTemplate(drop.hook.index())) continue;
        const signature = headers.callableType(syntax, drop.hook);
        if (request(headers, builder, drop.hook, drop.receiver, null, signature, reports, site, caller) === null) return false;
    }
    return true;
}

export function linkInterface(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, specialization: InstanceId | null,
    supply: InterfaceSupply, reports: mut<Reports>): boolean {
    const node = supply.site;
    const site = syntax.span(node);
    const existing = builder.instances.interfaces.witness(specialization, node);
    if (existing !== null && builder.instances.interfaces.table(existing).ready) return true;
    if (!reports.admitWork("specialization", 1, site)) return false;
    let caller = specialization === null ? null : builder.instances.edit(specialization);
    if (caller !== null && (!caller.prepare(headers.editTypes(), builder.substitutions, supply.source, reports, site)
        || !caller.prepare(headers.editTypes(), builder.substitutions, supply.destination, reports, site))) return false;
    const source = caller === null ? supply.source : caller.type(headers.types(), supply.source);
    const destination = caller === null ? supply.destination : caller.type(headers.types(), supply.destination);
    if (source.index() === destination.index()) return true;
    if (headers.types().kind(source) !== "Nominal" || headers.types().open(source) || headers.types().open(destination)) throw new Error("Invalid interface source");
    const owner = headers.types().nominalOwner(destination);
    const concrete = headers.types().nominalOwner(source);
    if (!builder.preparation.requireHeader(syntax, headers.inputs, concrete, node, reports)) return false;
    let head: NodeId | null = supply.head;
    if (caller !== null && headers.types().kind(supply.source) === "Variable") {
        const template = headers.declaredType(syntax, concrete);
        const required = headers.contracts.atHead(supply.head);
        head = headers.resolveClaim(builder.substitutions, template, source, required, caller.enclosing, caller.environment, reports, site);
    }
    if (head === null) {
        if (!reports.stopped()) reports.report(Finding.member("BOUND01", site, syntax.span(supply.head)));
        return false;
    }
    const claim = headers.contracts.atHead(head);
    if (claim.environment.owner.index() !== owner.index() || headers.types().nominalOwner(claim.receiver).index() !== concrete.index()) {
        throw new Error("Crossed witness claim");
    }
    const witness = builder.instances.interfaces.link(specialization, node, source, destination, claim.head, owner);
    const limit = syntax.definitionCount();
    const first = owner.index() + 1 + builder.instances.interfaces.table(witness).count();
    for (let next = first; next < limit && syntax.containingDeclaration(next) === owner.index(); next += 1) {
        if (!reports.admitWork("conformance", 1, site)) return false;
        const requirement = new DeclarationId(next);
        const selected = headers.implementation(claim.head, requirement);
        if (selected === null) {
            builder.preparation.requireWitness(head, requirement, node);
            return false;
        }
        const declaration = new DeclarationId(selected);
        const declared = headers.callableType(syntax, requirement);
        const signature = builder.substitutions.member(headers.editTypes(), destination, declared, reports, site);
        if (signature === null) return false;
        const target = syntax.isTemplate(selected)
            ? request(headers, builder, declaration, source, null, signature, reports, site, specialization)
            : new Destination(declaration, null);
        if (target === null) return false;
        builder.instances.interfaces.append(witness, new WitnessSlot(requirement, signature, target));
    }
    builder.instances.interfaces.finish(witness);
    return true;
}

function automaticPayload(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, site: NodeId,
    source: TypeId, head: NodeId, reports: mut<Reports>): boolean {
    const profile = builder.releases.profile(syntax, builder.bindings, headers, builder.substitutions, source, site, reports);
    if (profile === null) return false;
    if (!profile.mandatory) return true;
    reports.report(Finding.release("FINISH02", syntax.span(site), syntax.span(head)));
    return false;
}

function closeSupply(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, caller: InstanceId | null,
    supply: InterfaceSupply, reports: mut<Reports>): boolean {
    if (!linkInterface(syntax, headers, builder, caller, supply, reports)) return false;
    const witness = builder.instances.interfaces.witness(caller, supply.site);
    if (supply.access !== "Owned" || witness === null) return true;
    const source = builder.instances.interfaces.table(witness).source;
    const head = builder.instances.interfaces.table(witness).head;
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
        if (!reports.admitWork("specialization", 1, site)) return false;
        let instance = specialization === null ? null : builder.instances.edit(specialization);
        if (instance !== null && !instance.prepare(headers.editTypes(), builder.substitutions, slot.storage, reports, site)) return false;
        const actual = instance === null ? slot.storage : instance.type(headers.types(), slot.storage);
        if (instance !== null && headers.types().open(slot.storage)) {
            if (slot.role.binding() && syntax.kind(slot.source) === "Parameter"
                && syntax.isGenerator(slot.region)
                && !builder.releases.initialClose(syntax, bindings, headers, builder.substitutions, actual, slot.source, instance.site, reports)) return false;
            const terminal = slot.source.index() === bindings.definition(declaration).index()
                && bindings.hasDecorator(declaration, "FinishDecorator");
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
    const declaration = builder.instances.request(id).declaration;
    const end = bindings.extent(declaration);
    if (expansion.cursor === null) {
        const first = bindings.definition(declaration).index();
        if (!reports.admitWork("specialization", end - first, builder.instances.request(id).site)) return false;
        expansion.cursor = first;
    }
    while (expansion.cursor < end) {
        const node = new NodeId(expansion.cursor);
        expansion.cursor += 1;
        const site = syntax.span(node);
        const action = builder.action(node);
        const type = action === null ? headers.typeAt(node) : action.type;
        if (type !== null && !builder.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, type, reports, site)) return false;
        if (action === null) continue;
        const supply = builder.instances.interfaces.supply(node);
        if (supply !== null && !closeSupply(syntax, bindings, headers, builder, id, supply, reports)) {
            if (builder.preparation.pending()) expansion.cursor = node.index();
            return false;
        }
        if ((action.kind === "Construct" || action.kind === "ResourceBuild" || action.kind === "FixedArrayZero"
            || action.kind === "FixedArrayElements") && headers.types().open(action.type)) {
            const storage = builder.instances.request(id).type(headers.types(), action.type);
            if (!checkConstruction(syntax, bindings, headers, builder, storage, node, reports)) return false;
        }
        const signature = selectedSignature(action);
        if (signature !== null && !builder.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, signature, reports, site)) return false;
        if (!checkDetachedStorage(syntax, bindings, headers, builder, id, node, signature, reports)) return false;
        if (action.kind === "ExternalCall") {
            if (headers.external.selected(syntax, action.target.declaration).unsafe()) expansion.counts.append(node);
        } else if (action.kind === "FixedArrayZero" || action.kind === "FixedArrayElements") {
            const types = headers.types();
            if (types.open(types.extent(action.type))) {
                const extent = types.extent(builder.instances.request(id).type(types, action.type));
                if (!checkArrayShape(types, extent, action.requiredExtent, syntax.span(node), builder.instances.request(id).site, reports)) return false;
            }
        } else if (action.kind === "StaticRead") {
            if (!builder.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, action.variable, reports, site)) return false;
        } else if (action.kind === "Comptime") {
            expansion.requests.append(node);
        } else if (action.kind === "Arithmetic" || action.kind === "Compound") {
            if (shift(action.operator)) expansion.counts.append(node);
        } else if (action.kind === "IndexRead" || action.kind === "IndexCopy" || action.kind === "IndexPlace") {
            if (!action.bounded) expansion.counts.append(node);
            if (!builder.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, action.storage, reports, site)) return false;
        } else if (action.kind === "LocalRead" || action.kind === "LocalCopy" || action.kind === "LocalPlace"
            || action.kind === "PayloadRead" || action.kind === "PayloadCopy" || action.kind === "PayloadPlace"
            || action.kind === "FieldRead" || action.kind === "FieldCopy" || action.kind === "FieldPlace"
            || action.kind === "ParameterRead" || action.kind === "ParameterCopy" || action.kind === "ParameterPlace") {
            if (!builder.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, action.storage, reports, site)) return false;
        } else if (action.kind === "Coalesce") {
            if (!builder.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, action.present, reports, site)) return false;
        } else if (action.kind === "TypeTest") {
            if (!builder.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, action.target.pattern, reports, site)) return false;
            const subject = headers.types().parameterType(builder.instances.request(id).type(headers.types(), action.target.type), 0);
            const pattern = builder.instances.request(id).type(headers.types(), action.target.pattern);
            const result = partition(headers.editTypes(), subject, pattern, reports, site);
            if (result === null) return false;
            builder.instances.edit(id).recordTest(node, result);
        } else if (action.kind === "Construct" || action.kind === "MethodCall" || action.kind === "SourceCall"
            || action.kind === "OperatorCall" || action.kind === "OperatorUpdate") {
            if (!link(syntax, headers, builder, id, node, action, reports)) {
                if (builder.preparation.pending()) expansion.cursor = node.index();
                return false;
            }
        }
    }
    const closed = builder.instances.request(id);
    if (closed.type(headers.types(), headers.callableType(syntax, declaration)).index() !== closed.signature.index()) {
        throw new Error("Inconsistent instance signature");
    }
    if (!linkReleases(syntax, bindings, headers, builder, declaration, id, reports)) return false;
    expansion.prepared = true;
    return true;
}

export function linkRoots(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    reports: mut<Reports>): boolean {
    for (let index: uint32 = 0; index < builder.instances.interfaces.count(); index += 1) {
        const supply = builder.instances.interfaces.at(index);
        if (builder.templateSite(syntax, supply.site)) {
            if (supply.access === "Owned" && !automaticPayload(syntax, headers, builder, supply.site,
                supply.source, supply.head, reports)) return false;
        } else if (!closeSupply(syntax, bindings, headers, builder, null, supply, reports)) return false;
    }
    for (let position: uint32 = 0; position < builder.roots.count(); position += 1) {
        const node = builder.roots.at(position);
        const action = builder.action(node);
        if (action === null) throw new Error("Missing root invocation");
        if (!link(syntax, headers, builder, null, node, action, reports)) return false;
    }
    const releases = builder.releaseRoots;
    for (let index: uint32 = 0; releases !== null && index < releases.count(); index += 1) {
        if (!linkReleases(syntax, bindings, headers, builder, releases.at(index), null, reports)) return false;
    }
    return true;
}
