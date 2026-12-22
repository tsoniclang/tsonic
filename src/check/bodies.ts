import { is, move, Error, type mut, type uint32 } from "../platform/core.js";
import { type Family, type BinderValue, type ConstantValue } from "../names/symbol.js";
import { legacyArrowBody, legacyBody, legacyConstantValue, legacyIsTemplate, legacyKind, legacyLocalType,
    formClass, formConstructor, formConstructorName, formExternalFunction, formField, formInterface,
    formMember, formModuleConstant, formRequirement, formSelfType, formThis, formTypeAlias,
    formTypeArguments, formTypeHead, formValueName } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargeBodies, chargeCandidate, chargeDependency } from "../diagnostics/dimensions.js";
import { kindNominal } from "../types/domains.js";
import { actArithmetic, actCompound, actExternalCall } from "./action-kinds.js";

import { closeFailures } from "./failures.js";
import { checkAffinity } from "./transport.js";
import { checkConditions } from "./external.js";
import { queuedExpansion } from "./instances.js";
import { checkIndex } from "./indexing.js";
import { ScalarFacts } from "../evaluate/constants.js";
import { checkCount } from "./arithmetic.js";
import { Cursors, type Expansion, type Initializer, Request, type Witness } from "./preparation.js";
import { closureAction } from "./closures.js";
import { prepareHeader } from "./static-inputs.js";
import { ModuleValues, settleInitializer } from "./module-constants.js";
import { type DeclarationId, type Declaration } from "../names/declaration.js";
import { type InstanceDomain } from "../base/ids.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { applicationInstance, prepareInstance, linkRoots } from "./specialize.js";
import type { Bindings } from "../names/scopes.js";
import { type Reports, type TrialFindings } from "../diagnostics/reports.js";
import { checkInvocation } from "./invocation.js";
import { Initialization } from "./initialization.js";
import { PairIndex } from "../base/pair-index.js";
import { appendRow, createList, popRow, rowAt, rowCount } from "../platform/list.js";
import type { HeaderMark, Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { Bodies, CheckedBody } from "./body-data.js";
import { BodyBuilder } from "./contexts.js";
import type { BodyMark } from "./body-mark.js";

export function checkBodies(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): Bodies | null {
    if (reports.stopped()) return null;
    if (!syntax.admitPass(chargeBodies, reports)) return null;
    let bodies = new Bodies(syntax.count(), bindings.count());
    if (!buildBodies(syntax, bindings, headers, bodies, reports)) return null;
    return move(bodies);
}

function buildBodies(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, bodies: mut<Bodies>, reports: mut<Reports>): boolean {
    let builder = new BodyBuilder(syntax.count(), bindings, bodies);
    let constants = new IdList<Declaration>();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const definition = bindings.definition(id);
        builder.outsideDeclarations(definition.position);
        const kind = legacyKind(syntax, definition);
        if (kind.same(formModuleConstant)) {
            builder.constant(syntax, id, definition, bindings.extent(id));
            constants.append(id);
            continue;
        }
        if (kind.same(formClass) && bindings.initializer(id) === null) {
            new Initialization(id, syntax, null).complete(syntax, bindings, bindings.nameNode(id), reports);
            if (reports.stopped()) return false;
        }
        const scheduled = headers.resolved(syntax, id) || headers.inputs.pending(id);
        if (kind.same(formClass) || kind.same(formInterface) || kind.same(formExternalFunction)
            || kind.same(formRequirement) || kind.same(formField) || kind.same(formTypeAlias)) {
            builder.typeDeclaration(syntax, id, definition, bindings.extent(id), scheduled);
            continue;
        }
        if (scheduled && !legacyIsTemplate(syntax, id.position) && !reports.admitInstance(syntax.span(bindings.nameNode(id)))) {
            return false;
        }
        const annotation = kind.same(formConstructor) ? null : headers.annotation(syntax, id);
        const scope = bindings.blockScope(id);
        const block = bindings.blockNode(scope);
        builder.begin(syntax, id, definition, annotation, block, bindings.extent(id));
    }
    let values = new ModuleValues();
    let header: uint32 = 0;
    let closed = headers.inputs.count() === 0;
    let initializer: uint32 = 0;
    let cursors = new Cursors();
    let constant: uint32 = 0;
    let request: uint32 = 0;
    let declaration: uint32 = 0;
    let specialization: uint32 = 0;
    let linked = false;
    while (!reports.stopped()) {
        const application = builder.preparation.takeApplication();
        if (application !== null) {
            const instance = applicationInstance(syntax, headers, builder, application, reports);
            if (instance === null) return false;
            builder.output.instances.edit(instance).start();
            builder.preparation.begin(syntax, headers.inputs, cursors, Request.instance(instance, application.site));
            continue;
        }
        const current = builder.preparation.current();
        if (current !== null) {
            if (current.specialization !== null) {
                let expansion = cursors.expansion(current.specialization);
                const first = reports.findingCount();
                if (!expansion.prepared && !prepareInstance(syntax, bindings, headers, builder, expansion, reports)) {
                    if (reports.stopped()) return false;
                    if (!builder.preparation.pending()) {
                        if (!reports.hasErrors()) throw new Error("Unresolved instance");
                        expansion.valid = false;
                    }
                } else if (!completeExpansion(syntax, headers, builder, expansion, reports)) return false;
                if (!builder.output.instances.annotate(current.specialization, first, reports)) return false;
            } else if (current.header !== null || current.witness !== null) {
                const ready = current.header !== null
                    ? prepareHeader(syntax, bindings, headers, builder, current.header, reports)
                    : prepareWitness(syntax, bindings, headers, builder, current.witness, current.source, reports);
                if (!ready && !builder.preparation.pending()) {
                    if (reports.stopped()) return false;
                    if (!reports.hasErrors()) throw new Error("Unresolved signature dependency");
                    if (current.header !== null) headers.inputs.edit(current.header).failed = true;
                    else return move(builder).finish(headers.editTypes(), reports);
                }
            } else if (current.declaration === null) {
                throw new Error("Missing declaration request");
            } else if (!builder.preparation.requireHeader(syntax, headers.inputs, current.declaration, current.source, reports)) {
                if (!builder.preparation.pending() && !reports.stopped()) return move(builder).finish(headers.editTypes(), reports);
            } else if (current.initializing) {
                const id = current.declaration;
                if (headers.inputs.failed(id)) values.unavailable(legacyConstantValue(syntax, bindings.definition(id)));
                else {
                    let frame = cursors.initializer(id);
                    if (!values.prepare(syntax, bindings, headers, builder, frame, reports)) return false;
                    if (!builder.preparation.pending() && !prepareBody(syntax, bindings, headers, builder, id, values, frame, reports)) return false;
                }
            } else if (legacyKind(syntax, bindings.definition(current.declaration)).same(formModuleConstant)) {
                if (!builder.preparation.typed(current.declaration)) builder.preparation.needType(syntax, current.declaration, current.source, reports,
                    null);
                else values.evaluate(syntax, bindings, headers, builder, current.declaration, reports);
            } else if (headers.resolved(syntax, current.declaration) && !prepareBody(syntax, bindings, headers, builder, current.declaration, values, null, reports)) return false;
            if (reports.stopped()) return false;
            builder.preparation.advance(syntax, headers.inputs, cursors, builder.output.instances);
        } else if (header < headers.inputs.count()) {
            const task = headers.inputs.at(header);
            header += 1;
            if (!task.done) {
                builder.preparation.requireTask(syntax, task, bindings.nameNode(task.declaration), reports);
                builder.preparation.advance(syntax, headers.inputs, cursors, builder.output.instances);
            }
        } else if (!closed) {
            if (!headers.complete(bindings, reports)) return false;
            closed = true;
        } else if (initializer < constants.count()) {
            const id = constants.at(initializer);
            initializer += 1;
            if (!builder.preparation.typed(id)) builder.preparation.begin(syntax, headers.inputs, cursors, Request.initializer(id, bindings.nameNode(id)));
        } else if (constant < constants.count()) {
            const id = constants.at(constant);
            constant += 1;
            if (!builder.preparation.settled(id)) builder.preparation.begin(syntax, headers.inputs, cursors, Request.demand(id, bindings.nameNode(id)));
        } else if (request < builder.moduleRequests.count()) {
            const site = builder.moduleRequests.at(request);
            values.request(syntax, headers, builder, site, reports);
            if (builder.preparation.pending()) builder.preparation.advance(syntax, headers.inputs, cursors, builder.output.instances);
            else request += 1;
        } else if (declaration < bindings.count()) {
            const id = bindings.declarationAt(declaration);
            declaration += 1;
            if (!builder.preparation.settled(id) && builder.needsBody(id) && headers.resolved(syntax, id)
                && !legacyKind(syntax, bindings.definition(id)).same(formModuleConstant)) {
                builder.preparation.begin(syntax, headers.inputs, cursors, Request.demand(id, bindings.nameNode(id)));
            }
        } else if (!linked) {
            if (!values.checkBounds(syntax, headers, builder, reports) || !headers.finishDomains(syntax, reports)) return false;
            if (reports.hasErrors()) break;
            if (!linkRoots(syntax, bindings, headers, builder, reports)) {
                if (!reports.stopped() && !reports.hasErrors()) throw new Error("Unresolved body demand");
                break;
            }
            linked = true;
        } else if (specialization < builder.output.instances.count()) {
            const id = new Id<InstanceDomain>(specialization);
            let instance = builder.output.instances.edit(id);
            specialization += 1;
            if (!instance.state().same(queuedExpansion)) continue;
            instance.start();
            const site = bindings.nameNode(instance.declaration);
            builder.preparation.begin(syntax, headers.inputs, cursors, Request.instance(id, site));
        } else break;
    }
    if (reports.stopped()) return false;
    if (!headers.finishStorage(bindings, reports)) return false;
    if (!builder.replacements.close(syntax, bindings, headers, builder, reports)) return false;
    builder.replacements.rewind(0);
    let skipped: PairIndex | null = null;
    const firstFailure = builder.failures.first();
    if (firstFailure !== null && !reports.hasErrors()) {
        skipped = builder.failures.inactive(syntax.span(firstFailure), reports);
        if (skipped === null || !closeFailures(syntax, builder, headers, skipped, reports)) return false;
    }
    if (!builder.retention.close(syntax, builder.output.independent, reports)) return false;
    if (rowCount(headers.threadUses) !== 0 && !reports.hasErrors()) {
        if (skipped === null) skipped = builder.failures.inactive(rowAt(headers.threadUses, 0).site, reports);
        if (skipped === null || !checkAffinity(syntax, bindings, headers, builder, skipped, reports)) return false;
    }
    builder.outsideDeclarations(syntax.count());
    return move(builder).finish(headers.editTypes(), reports);
}

function prepareWitness(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    request: Witness | null, source: NodeId, reports: mut<Reports>): boolean {
    if (request === null) throw new Error("Missing requirement request");
    const claim = headers.contracts.atHead(request.head);
    const member = request.required;
    const types = headers.types();
    const nominal = types.kind(claim.receiver).same(kindNominal);
    if (!builder.preparation.requireHeader(syntax, headers.inputs, member, source, reports)) return false;
    if (nominal) {
        const owner = types.nominalOwner(claim.receiver);
        const target = bindings.instanceMember(owner, bindings.nameNode(member));
        if (target !== null && !builder.preparation.requireHeader(syntax, headers.inputs, target, source, reports)) return false;
    }
    return headers.checkWitness(bindings, claim, member, reports);
}

function completeExpansion(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, expansion: mut<Expansion>,
    reports: mut<Reports>): boolean {
    if (expansion.requests.count() === 0 && expansion.counts.count() === 0) return true;
    if (expansion.facts === null) expansion.facts = ScalarFacts.forBody(expansion.specialization);
    while (expansion.next < expansion.requests.count()) {
        const site = expansion.requests.at(expansion.next);
        if (!expansion.facts.request(syntax, builder, headers, site, reports)) {
            if (reports.stopped()) return false;
            if (builder.preparation.pending()) return true;
            expansion.valid = false;
        }
        expansion.next += 1;
    }
    while (expansion.countIndex < expansion.counts.count()) {
        const site = expansion.counts.at(expansion.countIndex);
        const action = builder.action(site);
        if (action === null) throw new Error("Missing bound operation");
        let valid: boolean;
        if (action.kind.same(actExternalCall)) {
            const target = builder.output.ops.externalCall.get(action).target;
            valid = checkConditions(syntax, builder, headers, expansion.facts, site, target, reports);
        } else if (action.kind.same(actCompound) || action.kind.same(actArithmetic)) {
            const domain = builder.output.ops.arithmetic.get(action).domain;
            valid = checkCount(syntax, builder, headers, expansion.facts, site, domain, reports);
        } else valid = checkIndex(syntax, builder, headers, expansion.facts, site, expansion.specialization, reports);
        if (!valid) {
            if (reports.stopped()) return false;
            if (builder.preparation.pending()) return true;
            expansion.valid = false;
        }
        expansion.countIndex += 1;
    }
    return true;
}

class TrialFrame {
    readonly decisions: BodyMark;
    readonly requirements: HeaderMark;
    readonly findings: TrialFindings;

    constructor(builder: BodyBuilder, headers: Headers, reports: mut<Reports>) {
        this.decisions = builder.mark();
        this.requirements = headers.mark();
        this.findings = reports.beginTrial();
    }
}

function independentArrow(syntax: Syntax, bindings: Bindings, owner: DeclarationId, site: NodeId, reports: mut<Reports>): boolean {
    if (bindings.captureCount(site) !== 0) return false;
    const end = syntax.subtreeEnd(site);
    if (!reports.admitWork(chargeDependency, end - site.position, syntax.span(site))) return false;
    for (let index = site.position; index < end; index += 1) {
        const node = new Id<Node>(index);
        const kind = legacyKind(syntax, node);
        if (kind.same(formThis) || kind.same(formSelfType) || kind.same(formMember) || kind.same(formConstructorName)
            || kind.same(formTypeArguments) || kind.same(formTypeHead) || bindings.inputSource(node) !== null) return false;
        if (!kind.same(formValueName)) continue;
        const binding = bindings.expressionValue(owner, node);
        if (binding === null) return false;
        if (is<BinderValue>(binding) || is<ConstantValue>(binding)) return false;
        const family = is<Family>(binding) ? binding : null;
        if (family !== null) {
            if (!reports.admitWork(chargeDependency, family.count(), syntax.span(node))) return false;
            for (let slot: uint32 = 0; slot < family.count(); slot += 1) {
                if (legacyIsTemplate(syntax, bindings.overload(family, slot).position)) return false;
            }
        }
    }
    return true;
}

function checkTrials(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    id: DeclarationId, reports: mut<Reports>): boolean {
    let frames = createList<TrialFrame>();
    let retry = false;
    while (true) {
        const context = builder.preparation.beginTrial(retry);
        retry = false;
        const site = context.site;
        const end = syntax.subtreeEnd(site);
        if (!reports.admitWork(chargeCandidate, end - site.position, syntax.span(site))) return false;
        appendRow(frames, new TrialFrame(builder, headers, reports));
        const closure = closureAction(syntax, builder, headers.types(), site, context.signature, context.moving);
        builder.decide(site, closure);
        builder.openScopes(id, null);
        const valid = checkInvocation(syntax, bindings, headers, builder, id, legacyArrowBody(syntax, site), site, reports);
        builder.takeScopes();
        if (reports.stopped()) return false;
        if (builder.preparation.waitingArrow()) continue;
        if (builder.preparation.pending()) return true;
        let frame = popRow(frames);
        builder.rewind(frame.decisions);
        headers.rewind(frame.requirements);
        const clean = reports.discardTrial(frame.findings);
        const independent = rowCount(frames) !== 0 && independentArrow(syntax, bindings, id, site, reports);
        if (reports.stopped()) return false;
        builder.preparation.answerArrow(clean && valid, independent);
        if (rowCount(frames) === 0) return true;
        let enclosing = popRow(frames);
        builder.rewind(enclosing.decisions);
        headers.rewind(enclosing.requirements);
        reports.discardTrial(enclosing.findings);
        retry = true;
    }
}

function prepareBody(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    id: DeclarationId, values: mut<ModuleValues>, initializer: Initializer | null, reports: mut<Reports>): boolean {
    const definition = bindings.definition(id);
    const root = initializer === null ? legacyBody(syntax, definition) : legacyConstantValue(syntax, definition);
    const first = initializer === null ? root : initializer.firstBlock;
    const mark = builder.beginAttempt();
    const requirements = headers.mark();
    while (true) {
        const findings = reports.bodyCheckpoint();
        builder.openScopes(id, first === null ? null : bindings.scopeOf(first));
        const complete = (initializer === null || legacyLocalType(syntax, definition) === null || headers.resolved(syntax, id))
            && checkInvocation(syntax, bindings, headers, builder, id, root, null, reports);
        const scopes = builder.takeScopes();
        if (reports.stopped()) return false;
        if (!builder.preparation.pending()) {
            builder.preparation.clearArrows();
            if (initializer !== null) {
                if (complete && settleInitializer(syntax, bindings, headers, builder, id, reports)) builder.complete(syntax, move(scopes), null);
                else values.unavailable(root);
            } else if (complete) {
                const signature = headers.callableType(syntax, id);
                builder.complete(syntax, move(scopes), new CheckedBody(id, definition, root, signature, headers.bodyResult(syntax, id, signature)));
            }
            return !reports.stopped();
        }
        if (builder.preparation.waitingArrow() && !checkTrials(syntax, bindings, headers, builder, id, reports)) return false;
        const end = syntax.subtreeEnd(root);
        if (!reports.admitWork(chargeBodies, end - root.position, syntax.span(root))) return false;
        builder.rewind(mark);
        headers.rewind(requirements);
        reports.abandonBody(findings);
        if (builder.preparation.pending()) {
            builder.preparation.clearArrows();
            return true;
        }
    }
}
