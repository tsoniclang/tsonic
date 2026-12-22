import { legacyIsTemplate } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { chargeConformance, chargeSpecialization } from "../diagnostics/dimensions.js";
import { issueBOUND01 } from "../diagnostics/codes.js";
import { kindNominal, kindVariable } from "../types/domains.js";
import { type DeclarationId, type Declaration } from "../names/declaration.js";
import { type InstanceId } from "../base/ids.js";
import { type TypeId } from "../types/type-rows.js";
import { type NodeId } from "../syntax/node.js";
import { type InterfaceSupply, WitnessSlot } from "./interfaces.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { type Environment } from "../types/environments.js";
import type { BodyBuilder } from "./contexts.js";
import { Destination } from "./instances.js";

export function requestInstance(headers: mut<Headers>, builder: mut<BodyBuilder>, declaration: DeclarationId, receiver: TypeId | null,
    actuals: Environment | null, signature: TypeId, reports: mut<Reports>, site: Span, caller: InstanceId | null): Destination | null {
    if (actuals !== null && (actuals.owner.position !== declaration.position || actuals.self !== null)) {
        throw new Error("Crossed instance arguments");
    }
    const domain: uint32 = actuals === null ? 0 : actuals.domain;
    const key = receiver === null ? domain : headers.editTypes().extendSequence(domain, receiver);
    const known = builder.output.instances.find(declaration, key);
    if (known !== null) {
        if (builder.output.instances.request(known).signature.position !== signature.position) throw new Error("Crossed instance signature");
        return new Destination(declaration, known);
    }
    if (!reports.admitInstance(site)) return null;
    const owner = receiver === null ? null : builder.substitutions.receiver(headers.editTypes(), receiver, reports, site);
    if (receiver !== null && owner === null) return null;
    if (actuals !== null && !builder.substitutions.validateInstance(headers.types(), actuals, reports, site)) return null;
    const environment = actuals ?? owner;
    if (environment === null) return null;
    const instance = builder.output.instances.register(declaration, key, receiver, signature, headers.bodyResult(builder.bindings.syntax(), declaration, signature),
        actuals === null ? null : owner, environment, site, caller);
    return new Destination(declaration, instance);
}

export function linkInterface(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, specialization: InstanceId | null,
    supply: InterfaceSupply, reports: mut<Reports>): boolean {
    const node = supply.site;
    const site = syntax.span(node);
    const existing = builder.output.instances.interfaces.witness(specialization, node);
    if (existing !== null && builder.output.instances.interfaces.table(existing).ready) return true;
    if (!reports.admitWork(chargeSpecialization, 1, site)) return false;
    let source = supply.source;
    let destination = supply.destination;
    if (specialization !== null) {
        let caller = builder.output.instances.edit(specialization);
        if (!caller.prepare(headers.editTypes(), builder.substitutions, source, reports, site)
            || !caller.prepare(headers.editTypes(), builder.substitutions, destination, reports, site)) return false;
        source = caller.type(headers.types(), source);
        destination = caller.type(headers.types(), destination);
    }
    if (source.position === destination.position) return true;
    if (!headers.types().kind(source).same(kindNominal) || headers.types().open(source) || headers.types().open(destination)) throw new Error("Invalid interface source");
    const owner = headers.types().nominalOwner(destination);
    const concrete = headers.types().nominalOwner(source);
    if (!builder.preparation.requireHeader(syntax, headers.inputs, concrete, node, reports)) return false;
    let head: NodeId | null = supply.head;
    if (specialization !== null && headers.types().kind(supply.source).same(kindVariable)) {
        const caller = builder.output.instances.request(specialization);
        const template = headers.declaredType(syntax, concrete);
        const required = headers.contracts.atHead(supply.head);
        head = headers.resolveClaim(builder.substitutions, template, source, required, caller.enclosing, caller.environment, reports, site);
    }
    if (head === null) {
        if (!reports.stopped()) reports.report(Finding.plain(issueBOUND01, site, syntax.span(supply.head)));
        return false;
    }
    const claim = headers.contracts.atHead(head);
    if (claim.environment.owner.position !== owner.position || headers.types().nominalOwner(claim.receiver).position !== concrete.position) {
        throw new Error("Crossed witness claim");
    }
    const witness = builder.output.instances.interfaces.link(specialization, node, source, destination, claim.head, owner);
    const limit = syntax.definitionCount();
    const first = owner.position + 1 + builder.output.instances.interfaces.table(witness).count();
    for (let next = first; next < limit && syntax.belongsTo(next, owner.position); next += 1) {
        if (!reports.admitWork(chargeConformance, 1, site)) return false;
        const requirement = new Id<Declaration>(next);
        const declaration = headers.implementation(claim.head, requirement);
        if (declaration === null) {
            builder.preparation.requireWitness(head, requirement, node);
            return false;
        }
        const declared = headers.callableType(syntax, requirement);
        const signature = builder.substitutions.member(headers.editTypes(), destination, declared, reports, site);
        if (signature === null) return false;
        const target = legacyIsTemplate(syntax, declaration.position)
            ? requestInstance(headers, builder, declaration, source, null, signature, reports, site, specialization)
            : new Destination(declaration, null);
        if (target === null) return false;
        builder.output.instances.interfaces.append(witness, new WitnessSlot(requirement, signature, target));
    }
    builder.output.instances.interfaces.finish(witness);
    return true;
}
