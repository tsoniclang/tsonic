import { DeclarationList } from "../model/id-lists.js";
import { closeFailures } from "./failures.js";
import { checkAffinity } from "./transport.js";
import { checkConditions } from "./external.js";
import { queuedExpansion } from "./instances.js";
import { checkIndex } from "./indexing.js";
import { ScalarFacts } from "../evaluate/constants.js";
import { checkCount } from "./arithmetic.js";
import { ArrowTrials, Cursors, type Expansion, type Initializer, Request, type Witness } from "./preparation.js";
import { closureAction } from "./closures.js";
import { prepareHeader } from "./static-inputs.js";
import { ModuleValues, settleInitializer } from "./module-constants.js";
import { type DeclarationId, InstanceId, NodeId } from "../model/ids.js";
import { applicationInstance, prepareInstance, linkRoots } from "./specialize.js";
import type { Bindings } from "../binding/scopes.js";
import { type Reports, type TrialFindings } from "../model/issues.js";
import { checkInvocation } from "./invocation.js";
import { Initialization } from "./initialization.js";
import { Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { PairIndex } from "../platform/pair-index.js";
import { appendRow, createList, popRow, rowAt, rowCount } from "../platform/list.js";
import type { HeaderMark, Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { type Bodies, BodyBuilder, type BodyMark, CheckedBody } from "./contexts.js";

export function checkBodies(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): Bodies | null {
    if (reports.stopped()) return null;
    if (!syntax.admitPass("bodies", reports)) return null;
    let builder = new BodyBuilder(syntax.count(), bindings);
    let constants = new DeclarationList();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const definition = bindings.definition(id);
        builder.outsideDeclarations(definition.index());
        const kind = syntax.kind(definition);
        if (kind === "ModuleConstant") {
            builder.constant(syntax, id, definition, bindings.extent(id));
            constants.append(id);
            continue;
        }
        if (kind === "Class" && bindings.initializer(id) === null) {
            new Initialization(id, syntax, null).complete(syntax, bindings, bindings.nameNode(id), reports);
            if (reports.stopped()) return null;
        }
        const scheduled = headers.resolved(syntax, id) || headers.inputs.pending(id);
        if (kind === "Class" || kind === "Interface" || kind === "ExternalFunction" || kind === "Requirement" || kind === "Field" || kind === "TypeAlias") {
            builder.typeDeclaration(syntax, id, definition, bindings.extent(id), scheduled);
            continue;
        }
        if (scheduled && !syntax.isTemplate(id.index()) && !reports.admitInstance(syntax.span(bindings.nameNode(id)))) {
            return null;
        }
        const annotation = kind === "Constructor" ? null : headers.annotation(syntax, id);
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
            if (instance === null) return null;
            builder.instances.edit(instance).start();
            builder.preparation.begin(syntax, headers.inputs, cursors, Request.instance(instance, application.site));
            continue;
        }
        const current = builder.preparation.current();
        if (current !== null) {
            if (current.specialization !== null) {
                let expansion = cursors.expansion(current.specialization);
                const first = reports.findingCount();
                if (!expansion.prepared && !prepareInstance(syntax, bindings, headers, builder, expansion, reports)) {
                    if (reports.stopped()) return null;
                    if (!builder.preparation.pending()) {
                        if (!reports.hasErrors()) throw new Error("Unresolved instance");
                        expansion.valid = false;
                    }
                } else if (!completeExpansion(syntax, headers, builder, expansion, reports)) return null;
                if (!builder.instances.annotate(current.specialization, first, reports)) return null;
            } else if (current.header !== null || current.witness !== null) {
                const ready = current.header !== null
                    ? prepareHeader(syntax, bindings, headers, builder, current.header, reports)
                    : prepareWitness(syntax, bindings, headers, builder, current.witness, current.source, reports);
                if (!ready && !builder.preparation.pending()) {
                    if (reports.stopped()) return null;
                    if (!reports.hasErrors()) throw new Error("Unresolved signature dependency");
                    if (current.header !== null) headers.inputs.edit(current.header).failed = true;
                    else return builder.finish(headers.editTypes(), new PairIndex(), reports);
                }
            } else if (current.declaration === null) {
                throw new Error("Missing declaration request");
            } else if (!builder.preparation.requireHeader(syntax, headers.inputs, current.declaration, current.source, reports)) {
                if (!builder.preparation.pending() && !reports.stopped()) return builder.finish(headers.editTypes(), new PairIndex(), reports);
            } else if (current.initializing) {
                const id = current.declaration;
                if (headers.inputs.failed(id)) values.unavailable(syntax.constantValue(bindings.definition(id)));
                else {
                    let frame = cursors.initializer(id);
                    if (!values.prepare(syntax, bindings, headers, builder, frame, reports)) return null;
                    if (!builder.preparation.pending() && !prepareBody(syntax, bindings, headers, builder, id, values, frame, reports)) return null;
                }
            } else if (syntax.kind(bindings.definition(current.declaration)) === "ModuleConstant") {
                if (!builder.preparation.typed(current.declaration)) builder.preparation.needType(syntax, current.declaration, current.source, reports,
                    null);
                else values.evaluate(syntax, bindings, headers, builder, current.declaration, reports);
            } else if (headers.resolved(syntax, current.declaration) && !prepareBody(syntax, bindings, headers, builder, current.declaration, values, null, reports)) return null;
            if (reports.stopped()) return null;
            builder.preparation.advance(syntax, headers.inputs, cursors, builder.instances);
        } else if (header < headers.inputs.count()) {
            const task = headers.inputs.at(header);
            header += 1;
            if (!task.done) {
                builder.preparation.requireTask(syntax, task, bindings.nameNode(task.declaration), reports);
                builder.preparation.advance(syntax, headers.inputs, cursors, builder.instances);
            }
        } else if (!closed) {
            if (!headers.complete(bindings, reports)) return null;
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
            if (builder.preparation.pending()) builder.preparation.advance(syntax, headers.inputs, cursors, builder.instances);
            else request += 1;
        } else if (declaration < bindings.count()) {
            const id = bindings.declarationAt(declaration);
            declaration += 1;
            if (!builder.preparation.settled(id) && builder.needsBody(id) && headers.resolved(syntax, id) && syntax.kind(bindings.definition(id)) !== "ModuleConstant") {
                builder.preparation.begin(syntax, headers.inputs, cursors, Request.demand(id, bindings.nameNode(id)));
            }
        } else if (!linked) {
            if (!values.checkBounds(syntax, headers, builder, reports) || !headers.finishDomains(syntax, reports)) return null;
            if (reports.hasErrors()) break;
            if (!linkRoots(syntax, bindings, headers, builder, reports)) {
                if (!reports.stopped() && !reports.hasErrors()) throw new Error("Unresolved body demand");
                break;
            }
            linked = true;
        } else if (specialization < builder.instances.count()) {
            const id = new InstanceId(specialization);
            let instance = builder.instances.edit(id);
            specialization += 1;
            if (!instance.state().same(queuedExpansion)) continue;
            instance.start();
            const site = bindings.nameNode(instance.declaration);
            builder.preparation.begin(syntax, headers.inputs, cursors, Request.instance(id, site));
        } else break;
    }
    if (reports.stopped()) return null;
    if (!headers.finishStorage(bindings, reports)) return null;
    if (!builder.replacements.close(syntax, bindings, headers, builder, reports)) return null;
    builder.replacements.rewind(0);
    let skipped: PairIndex | null = null;
    const firstFailure = builder.failures.first();
    if (firstFailure !== null && !reports.hasErrors()) {
        skipped = builder.failures.inactive(syntax.span(firstFailure), reports);
        if (skipped === null || !closeFailures(syntax, builder, headers, skipped, reports)) return null;
    }
    let independent = new PairIndex();
    if (!builder.retention.close(syntax, independent, reports)) return null;
    if (rowCount(headers.threadUses) !== 0 && !reports.hasErrors()) {
        if (skipped === null) skipped = builder.failures.inactive(rowAt(headers.threadUses, 0).site, reports);
        if (skipped === null || !checkAffinity(syntax, bindings, headers, builder, skipped, reports)) return null;
    }
    builder.outsideDeclarations(syntax.count());
    return builder.finish(headers.editTypes(), independent, reports);
}

function prepareWitness(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    request: Witness | null, source: NodeId, reports: mut<Reports>): boolean {
    if (request === null) throw new Error("Missing requirement request");
    const claim = headers.contracts.atHead(request.head);
    const member = request.required;
    const types = headers.types();
    const nominal = types.kind(claim.receiver) === "Nominal";
    if (!builder.preparation.requireHeader(syntax, headers.inputs, member, source, reports)) return false;
    if (nominal) {
        const owner = types.nominalOwner(claim.receiver);
        const target = bindings.instanceMember(owner, bindings.nameNode(member));
        if (target !== null && !builder.preparation.requireHeader(syntax, headers.inputs, target, source, reports)) return false;
    }
    if (!headers.checkWitness(bindings, claim, member, reports)) return false;
    const answers = nominal ? headers.conformance.implementations : headers.conformance.requirements;
    return answers.lookup(claim.head.index(), member.index()) !== null;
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
        if (action.kind === "ExternalCall") {
            const target = action.target;
            valid = checkConditions(syntax, builder, headers, expansion.facts, site, target, reports);
        } else if (action.kind === "Compound" || action.kind === "Arithmetic") {
            const domain = action.domain;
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
    parent: ArrowTrials;
    readonly decisions: BodyMark;
    readonly requirements: HeaderMark;
    readonly findings: TrialFindings;

    constructor(parent: owned<ArrowTrials>, builder: BodyBuilder, headers: Headers, reports: mut<Reports>) {
        this.parent = parent;
        this.decisions = builder.mark();
        this.requirements = headers.mark();
        this.findings = reports.beginTrial();
    }
}

function independentArrow(syntax: Syntax, bindings: Bindings, owner: DeclarationId, site: NodeId, reports: mut<Reports>): boolean {
    if (bindings.captureCount(site) !== 0) return false;
    const end = syntax.subtreeEnd(site);
    if (!reports.admitWork("dependency", end - site.index(), syntax.span(site))) return false;
    for (let index = site.index(); index < end; index += 1) {
        const node = new NodeId(index);
        const kind = syntax.kind(node);
        if (kind === "This" || kind === "SelfType" || kind === "Member" || kind === "ConstructorName"
            || kind === "TypeArguments" || kind === "TypeHead" || bindings.inputSource(node) !== null) return false;
        if (kind !== "ValueName") continue;
        const binding = bindings.expressionValue(owner, node);
        if (binding === null) return false;
        if (binding === "Absence") continue;
        if (binding.kind === "StaticParameter" || binding.kind === "Constant") return false;
        if (binding.kind === "Family") {
            if (!reports.admitWork("dependency", binding.count(), syntax.span(node))) return false;
            for (let slot: uint32 = 0; slot < binding.count(); slot += 1) {
                if (syntax.isTemplate(bindings.overload(binding, slot).index())) return false;
            }
        }
    }
    return true;
}

function checkTrials(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    id: DeclarationId, reports: mut<Reports>): boolean {
    let frames = createList<TrialFrame>();
    let trial: ArrowTrials | null = null;
    while (true) {
        const parent = builder.preparation.takeArrows();
        if (parent.waiting === null) throw new Error("Missing arrow context");
        const context = parent.waiting;
        const site = context.site;
        const end = syntax.subtreeEnd(site);
        if (!reports.admitWork("candidate", end - site.index(), syntax.span(site))) return false;
        appendRow(frames, new TrialFrame(parent, builder, headers, reports));
        builder.preparation.resumeArrows(trial ?? new ArrowTrials(true));
        trial = null;
        const closure = closureAction(syntax, builder, headers.types(), site, context.signature, context.moving);
        builder.decide(site, closure);
        builder.openScopes(id, null);
        const valid = checkInvocation(syntax, bindings, headers, builder, id, syntax.arrowBody(site), site, reports);
        builder.takeScopes();
        if (reports.stopped()) return false;
        if (builder.preparation.waitingArrow()) continue;
        if (builder.preparation.pending()) return true;
        let frame = popRow(frames);
        builder.rewind(frame.decisions);
        headers.rewind(frame.requirements);
        const clean = reports.discardTrial(frame.findings);
        const independent = frame.parent.nested && independentArrow(syntax, bindings, id, site, reports);
        if (reports.stopped()) return false;
        builder.preparation.answerArrow(frame.parent, clean && valid, independent);
        if (rowCount(frames) === 0) return true;
        let enclosing = popRow(frames);
        builder.rewind(enclosing.decisions);
        headers.rewind(enclosing.requirements);
        reports.discardTrial(enclosing.findings);
        trial = builder.preparation.takeArrows();
        builder.preparation.resumeArrows(enclosing.parent);
    }
}

function prepareBody(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    id: DeclarationId, values: mut<ModuleValues>, initializer: Initializer | null, reports: mut<Reports>): boolean {
    const definition = bindings.definition(id);
    const root = initializer === null ? syntax.body(definition) : syntax.constantValue(definition);
    const first = initializer === null ? root : initializer.firstBlock;
    const mark = builder.beginAttempt();
    const requirements = headers.mark();
    while (true) {
        const findings = reports.bodyCheckpoint();
        builder.openScopes(id, first === null ? null : bindings.scopeOf(first));
        const complete = (initializer === null || syntax.localType(definition) === null || headers.resolved(syntax, id))
            && checkInvocation(syntax, bindings, headers, builder, id, root, null, reports);
        const scopes = builder.takeScopes();
        if (reports.stopped()) return false;
        if (!builder.preparation.pending()) {
            builder.preparation.clearArrows();
            if (initializer !== null) {
                if (complete && settleInitializer(syntax, bindings, headers, builder, id, reports)) builder.complete(syntax, scopes, null);
                else values.unavailable(root);
            } else if (complete) {
                const signature = headers.callableType(syntax, id);
                builder.complete(syntax, scopes, new CheckedBody(id, definition, root, signature, headers.bodyResult(syntax, id, signature)));
            }
            return !reports.stopped();
        }
        if (builder.preparation.waitingArrow() && !checkTrials(syntax, bindings, headers, builder, id, reports)) return false;
        const end = syntax.subtreeEnd(root);
        if (!reports.admitWork("bodies", end - root.index(), syntax.span(root))) return false;
        builder.rewind(mark);
        headers.rewind(requirements);
        reports.abandonBody(findings);
        if (builder.preparation.pending()) {
            builder.preparation.clearArrows();
            return true;
        }
    }
}
