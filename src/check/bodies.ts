import { checkIndex } from "./indexing.js";
import { ScalarFacts } from "../evaluate/constants.js";
import { checkCount } from "./arithmetic.js";
import { ArrowTrials, Demand, Expansion, Initializer, type Witness } from "./preparation.js";
import { closureAction } from "./closures.js";
import { prepareHeader } from "./static-inputs.js";
import { ModuleValues } from "./module-constants.js";
import { type DeclarationId, NodeId } from "../model/ids.js";
import { checkMember } from "../signatures/interfaces.js";
import { applicationInstance, prepareInstance, linkRoots } from "./specialize.js";
import type { Bindings } from "../binding/scopes.js";
import { Finding, type Reports, type TrialFindings } from "../model/issues.js";
import { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { HeaderMark, Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { applyEdge } from "./refinement.js";
import { Repetition } from "./loops.js";
import { Jump } from "./operations.js";
import { Control } from "./control.js";
import { ArrowBody, LocalFlow } from "./locals.js";
import { Initialization, type Split } from "./initialization.js";
import { checkResult, checkStatement } from "./expressions.js";
import { type Bodies, BodyBuilder, type BodyMark, CheckedBody, Completion, ScopeExits } from "./contexts.js";

export function checkBodies(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): Bodies | null {
    if (reports.stopped()) return null;
    if (!syntax.admitPass("bodies", reports)) return null;
    const builder = new BodyBuilder(syntax.count(), bindings);
    const constants = new List<DeclarationId>();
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
            new Initialization(id, syntax).complete(syntax, bindings, bindings.nameNode(id), reports);
            if (reports.stopped()) return null;
        }
        const scheduled = headers.resolved(id) || headers.inputs.pending(id) !== null;
        if (kind === "Class" || kind === "Interface" || kind === "Requirement" || kind === "Field" || kind === "TypeAlias") {
            builder.typeDeclaration(syntax, id, definition, bindings.extent(id), scheduled);
            continue;
        }
        if (scheduled && !syntax.isTemplate(id.index()) && !reports.admitInstance(syntax.span(bindings.nameNode(id)))) {
            return null;
        }
        const annotation = kind === "Constructor" ? null : headers.annotation(id);
        const scope = bindings.blockScope(id);
        const block = bindings.blockNode(scope);
        builder.begin(syntax, id, definition, annotation, block, bindings.extent(id));
    }
    const values = new ModuleValues();
    let header: uint32 = 0;
    let closed = headers.inputs.count() === 0;
    let initializer: uint32 = 0;
    const preparation = builder.preparation;
    let constant: uint32 = 0;
    let request: uint32 = 0;
    let declaration: uint32 = 0;
    let specialization: uint32 = 0;
    let linked = false;
    while (!reports.stopped()) {
        const application = preparation.takeApplication();
        if (application !== null) {
            const instance = applicationInstance(syntax, headers, builder, application, reports);
            if (instance === null) return null;
            instance.start();
            preparation.expand(new Expansion(instance, application.site));
            continue;
        }
        const current = preparation.current();
        if (current !== null) {
            if (current.kind === "Expansion") {
                if (!current.prepared && !prepareInstance(syntax, bindings, headers, builder, current, reports)) {
                    if (reports.stopped()) return null;
                    if (!preparation.pending()) {
                        if (!reports.hasErrors()) throw new Error("Unresolved instance");
                        current.valid = false;
                    }
                } else if (!completeExpansion(syntax, headers, builder, current, reports)) return null;
            } else if (current.kind === "Header" || current.kind === "Witness") {
                const ready = current.kind === "Header"
                    ? prepareHeader(syntax, bindings, headers, builder, current.task, reports)
                    : prepareWitness(syntax, bindings, headers, builder, current, reports);
                if (!ready && !preparation.pending()) {
                    if (reports.stopped()) return null;
                    if (!reports.hasErrors()) throw new Error("Unresolved signature dependency");
                    if (current.kind === "Header") current.task.failed = true;
                    else return builder.finish(reports);
                }
            } else if (!preparation.requireHeader(syntax, headers.inputs.pending(current.declaration), current.source, reports)) {
                if (!preparation.pending() && !reports.stopped()) return builder.finish(reports);
            } else if (current.kind === "Initializer") {
                if (!values.prepare(syntax, bindings, headers, builder, current, reports)) return null;
            } else if (syntax.kind(bindings.definition(current.declaration)) === "ModuleConstant") {
                if (!preparation.typed(current.declaration)) preparation.needType(syntax, current.declaration, current.source, reports);
                else values.evaluate(syntax, bindings, headers, builder, current.declaration, reports);
            } else if (headers.resolved(current.declaration) && !prepareBody(syntax, bindings, headers, builder, current.declaration, reports)) return null;
            if (reports.stopped()) return null;
            preparation.advance();
        } else if (header < headers.inputs.count()) {
            const task = headers.inputs.at(header);
            header += 1;
            if (!task.done) {
                preparation.requireHeader(syntax, task, bindings.nameNode(task.declaration), reports);
                preparation.advance();
            }
        } else if (!closed) {
            if (!headers.complete(bindings, reports)) return null;
            closed = true;
        } else if (initializer < constants.count()) {
            const id = constants.at(initializer);
            initializer += 1;
            if (!preparation.typed(id)) preparation.begin(new Initializer(syntax, id, bindings.nameNode(id)));
        } else if (constant < constants.count()) {
            const id = constants.at(constant);
            constant += 1;
            if (!preparation.settled(id)) preparation.begin(new Demand(id, bindings.nameNode(id)));
        } else if (request < values.requests.count()) {
            values.request(syntax, headers, builder, values.requests.at(request), reports);
            if (preparation.pending()) preparation.advance();
            else request += 1;
        } else if (declaration < bindings.count()) {
            const id = bindings.declarationAt(declaration);
            declaration += 1;
            if (!preparation.settled(id) && builder.needsBody(id) && headers.resolved(id)) {
                preparation.begin(new Demand(id, bindings.nameNode(id)));
            }
        } else if (!linked) {
            if (!values.checkBounds(syntax, headers, builder, reports) || !headers.finishDomains(reports)) return null;
            if (reports.hasErrors()) break;
            if (!linkRoots(syntax, headers, builder, reports)) {
                if (!reports.stopped() && !reports.hasErrors()) throw new Error("Unresolved body demand");
                break;
            }
            linked = true;
        } else if (specialization < builder.instances.count()) {
            const instance = builder.instances.request(specialization);
            specialization += 1;
            if (instance.phase() !== "Cold") continue;
            instance.start();
            preparation.expand(new Expansion(instance, bindings.nameNode(instance.declaration)));
        } else break;
    }
    if (reports.stopped()) return null;
    if (!headers.finishStorage(bindings, reports)) return null;
    if (!builder.failures.close(syntax, builder, headers.types(), reports)) return null;
    builder.outsideDeclarations(syntax.count());
    return builder.finish(reports);
}

function prepareWitness(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    request: Witness, reports: mut<Reports>): boolean {
    const claim = request.contract;
    const member = request.required;
    const types = headers.types();
    const source = request.source;
    const nominal = types.kind(claim.receiver) === "Nominal";
    if (!builder.preparation.requireHeader(syntax, headers.inputs.pending(member), source, reports)) return false;
    if (nominal) {
        const owner = types.nominalOwner(claim.receiver);
        const target = bindings.member(owner, bindings.nameNode(member), "Instance");
        if (target !== null && !builder.preparation.requireHeader(syntax, headers.inputs.pending(target), source, reports)) return false;
    }
    const results = headers.conformance;
    if (!checkMember(syntax, bindings, types, headers.formation(), claim, member, results, reports)) return false;
    const answers = nominal ? results.implementations : results.requirements;
    return answers.lookup(claim.head.index(), member.index()) !== null;
}

function completeExpansion(syntax: Syntax, headers: Headers, builder: BodyBuilder, expansion: mut<Expansion>,
    reports: mut<Reports>): boolean {
    if (expansion.requests.count() === 0 && expansion.counts.count() === 0) return true;
    if (expansion.facts === null) expansion.facts = new ScalarFacts("Body", expansion.instance);
    const facts = expansion.facts;
    while (expansion.next < expansion.requests.count()) {
        const site = expansion.requests.at(expansion.next);
        if (!facts.request(syntax, builder, headers.types(), site, reports)) {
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
        const valid = action.kind === "Compound" || action.kind === "Arithmetic"
            ? checkCount(syntax, builder, headers.types(), facts, site, action, reports)
            : checkIndex(syntax, builder, headers.types(), facts, site, expansion.instance, reports);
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
    readonly parent: ArrowTrials;
    readonly trial: ArrowTrials;
    readonly decisions: BodyMark;
    readonly requirements: HeaderMark;
    readonly findings: TrialFindings;

    constructor(parent: ArrowTrials, trial: ArrowTrials, builder: BodyBuilder, headers: Headers, reports: mut<Reports>) {
        this.parent = parent;
        this.trial = trial;
        this.decisions = builder.mark();
        this.requirements = headers.mark();
        this.findings = reports.beginTrial();
    }
}

function independentArrow(syntax: Syntax, bindings: Bindings, owner: DeclarationId, site: NodeId, reports: mut<Reports>): boolean {
    const end = syntax.subtreeEnd(site);
    if (!reports.admitWork("dependency", end - site.index(), syntax.span(site))) return false;
    for (let index = site.index(); index < end; index += 1) {
        const node = new NodeId(index);
        const kind = syntax.kind(node);
        if (kind === "This" || kind === "SelfType" || kind === "Member" || kind === "ConstructorName"
            || kind === "TypeArguments" || kind === "TypeHead" || bindings.inputSource(node) !== null) return false;
        if (kind !== "ValueName") continue;
        const binding = bindings.expressionValue(syntax, owner, node);
        if (binding === null) return false;
        if (binding === "Absence") continue;
        if (binding.kind === "Local" && binding.declaration.index() < site.index()) return false;
        if (binding.kind === "Parameter" || binding.kind === "StaticParameter" || binding.kind === "Constant") return false;
        if (binding.kind === "Family") {
            if (!reports.admitWork("dependency", binding.count(), syntax.span(node))) return false;
            for (let slot: uint32 = 0; slot < binding.count(); slot += 1) {
                if (syntax.isTemplate(binding.at(slot).index())) return false;
            }
        }
    }
    return true;
}

function checkTrials(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    id: DeclarationId, reports: mut<Reports>): boolean {
    const preparation = builder.preparation;
    const frames = new List<TrialFrame>();
    let trial: ArrowTrials | null = null;
    while (true) {
        const parent = preparation.arrows;
        if (parent === null || parent.waiting === null) throw new Error("Missing arrow context");
        const context = parent.waiting;
        const site = context.site;
        const end = syntax.subtreeEnd(site);
        if (!reports.admitWork("candidate", end - site.index(), syntax.span(site))) return false;
        trial ??= new ArrowTrials(context, parent.independent);
        const frame = new TrialFrame(parent, trial, builder, headers, reports);
        frames.append(frame);
        preparation.arrows = trial;
        builder.decide(site, closureAction(syntax, builder, headers.types(), site, context.signature));
        const valid = checkArrows(syntax, bindings, headers, builder, id, frame.decisions.arrows, new List(), reports);
        if (reports.stopped()) return false;
        if (trial.waiting !== null) {
            trial = null;
            continue;
        }
        if (preparation.pending()) return true;
        frames.pop();
        builder.rewind(frame.decisions, site.index(), end);
        headers.rewind(frame.requirements);
        const clean = reports.discardTrial(frame.findings);
        const independent = parent.subject !== null && independentArrow(syntax, bindings, id, site, reports);
        if (reports.stopped()) return false;
        parent.answer(clean && valid, independent);
        preparation.arrows = parent;
        if (frames.count() === 0) return true;
        const enclosing = frames.pop();
        const outer = enclosing.trial.subject;
        if (outer === null) throw new Error("Missing enclosing arrow");
        builder.rewind(enclosing.decisions, outer.site.index(), syntax.subtreeEnd(outer.site));
        headers.rewind(enclosing.requirements);
        reports.discardTrial(enclosing.findings);
        trial = enclosing.trial;
        preparation.arrows = enclosing.parent;
    }
}

function prepareBody(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    id: DeclarationId, reports: mut<Reports>): boolean {
    const mark = builder.mark();
    const requirements = headers.mark();
    const preparation = builder.preparation;
    while (true) {
        const findings = reports.bodyCheckpoint();
        const body = checkBody(syntax, bindings, headers, builder, id, reports);
        if (reports.stopped()) return false;
        if (!preparation.pending()) {
            preparation.arrows = null;
            if (body !== null) builder.complete(id, body, !syntax.isTemplate(id.index()));
            return true;
        }
        if (preparation.arrows?.waiting && !checkTrials(syntax, bindings, headers, builder, id, reports)) return false;
        const block = bindings.blockNode(bindings.blockScope(id));
        const end = syntax.subtreeEnd(block);
        if (!reports.admitWork("bodies", end - block.index(), syntax.span(block))) return false;
        builder.rewind(mark, block.index(), end);
        headers.rewind(requirements);
        reports.abandonBody(findings);
        if (preparation.pending()) {
            preparation.arrows = null;
            return true;
        }
    }
}

function checkBody(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    id: DeclarationId, reports: mut<Reports>): CheckedBody | null {
    const definition = bindings.definition(id);
    const constructor = syntax.kind(definition) === "Constructor";
    const scope = bindings.blockScope(id);
    const block = bindings.blockNode(scope);
    const ranges = new List<ScopeExits | null>();
    const locals = new LocalFlow(new Initialization(constructor ? bindings.parent(id) : null, syntax));
    const start = builder.arrows.count();
    const valid = checkBlock(syntax, bindings, headers, builder, id, block, locals, ranges, reports);
    if (!checkArrows(syntax, bindings, headers, builder, id, start, ranges, reports) || !valid) return null;
    return new CheckedBody(id, definition, scope, headers.callableType(id), headers.resultType(id), ranges);
}

function checkArrows(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    id: DeclarationId, start: uint32, ranges: mut<List<ScopeExits | null>>, reports: mut<Reports>): boolean {
    let valid = true;
    for (let index = start; index < builder.arrows.count(); index += 1) {
        if (builder.preparation.pending() || reports.stopped()) return false;
        const site = builder.arrows.at(index);
        const closure = builder.action(site);
        if (closure?.kind !== "Closure") throw new Error("Missing closure");
        const result = headers.types().resultType(closure.type);
        const flow = new LocalFlow(new Initialization(null, syntax), new ArrowBody(site, result));
        const body = syntax.arrowBody(site);
        if (syntax.kind(body) === "Block") {
            if (!checkBlock(syntax, bindings, headers, builder, id, body, flow, ranges, reports)) valid = false;
        } else if (checkStatement(syntax, bindings, headers, id, builder, body, flow, reports) === null
            || !checkResult(syntax, builder, headers.types(), syntax.arrowResult(site) ?? site, body, result, reports)) {
            valid = false;
        }
    }
    while (builder.arrows.count() > start) builder.arrows.pop();
    return valid;
}

function checkBlock(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, id: DeclarationId,
    block: NodeId, locals: mut<LocalFlow>, ranges: mut<List<ScopeExits | null>>, reports: mut<Reports>): boolean {
    const scope = bindings.blockScope(id);
    const writes = locals.writes;
    const definition = locals.arrow?.site ?? bindings.definition(id);
    const resultKind = headers.types().kind(locals.arrow?.result ?? headers.resultType(id));
    const control = new Control(syntax, block);
    let exits = new List<Completion>();
    const loops = new List<Repetition>();
    let retry: Repetition | null = null;
    const branches = new List<Split>();
    let valid = true;
    while (true) {
        const point = control.point();
        if (point === "End") break;
        if (point === "Open") {
            const loop: Repetition = retry ?? new Repetition(control.statement(), exits);
            retry = null;
            if (!loop.start(syntax, bindings, headers, id, control, builder, locals, ranges, reports)) return false;
            loops.append(loop);
            exits = loop.exits;
            continue;
        }
        if (point === "Back") {
            const loop = loops.pop();
            const outcome = loop.finish(syntax, bindings, headers, id, control, builder, locals, ranges, reports);
            if (outcome === null) return false;
            exits = loop.previous;
            if (outcome === "Repeat") retry = loop;
            else if (!loop.valid) {
                if (loops.count() === 0) valid = false;
                else loops.at(loops.count() - 1).valid = false;
            }
            continue;
        }
        if (point === "Enter") {
            control.enter(exits.count());
            continue;
        }
        if (point === "Leave") {
            const closed = control.leave();
            if (builder.preparation.trial()) continue;
            if (control.live() && !writes.leaveScope(syntax, closed.node.index() === block.index() ? definition : closed.node, reports)) {
                if (reports.stopped()) return false;
                if (loops.count() === 0) valid = false;
                else loops.at(loops.count() - 1).valid = false;
            }
            const slot = bindings.scopeOf(closed.node).index() - scope.index();
            ScopeExits.store(ranges, slot, new ScopeExits(closed.node, closed.first, exits, control.live()));
            continue;
        }
        if (point === "Alternate") {
            const split = branches.at(branches.count() - 1);
            if (!writes.alternate(split, control.live(), syntax.span(control.selection()), reports)) return false;
            const action = builder.action(control.selection());
            if (action?.kind === "Branch" && !applyEdge(writes, headers.types(), action.refinement, false,
                syntax.span(control.selection()), reports)) return false;
            control.alternate();
            continue;
        }
        if (point === "Join") {
            if (!writes.join(branches.pop(), control.thenContinues(), control.live(), headers.types(), syntax.span(control.selection()), reports)) return false;
            control.join();
            continue;
        }
        const statement = control.statement();
        const form = syntax.kind(statement);
        const current = loops.count() === 0 ? null : loops.at(loops.count() - 1);
        if (form === "Break" || form === "Continue") {
            if (current === null) {
                if (!reports.report(Finding.simple("LOOP01", syntax.span(statement)))) return false;
                valid = false;
            } else {
                builder.decide(statement, new Jump(form, headers.types().primitive("Void"), current.node));
                if (control.live()) {
                    if (!writes.holes.complete(syntax.loopBody(current.node), syntax.span(statement), reports)) {
                        if (reports.stopped()) return false;
                        current.valid = false;
                    }
                    const jump = new Completion(form, statement);
                    exits.append(jump);
                    if (!current.transfer(syntax, headers, locals, jump, reports)) return false;
                }
                control.jump(form);
            }
            control.advance(true, null);
            continue;
        }
        writes.enter(control.live());
        const completion = checkStatement(syntax, bindings, headers, id, builder, statement, locals, reports);
        if (reports.stopped() || builder.preparation.pending()) return false;
        let accepted = completion !== null;
        const terminator = completion ?? (form === "Return" ? "Return" : "Normal");
        if (control.live() && terminator !== "Normal") {
            if (terminator === "Return" && ((accepted && !writes.holes.complete(definition, syntax.span(statement), reports))
                || !writes.complete(syntax, bindings, statement, reports))) accepted = false;
            if (reports.stopped()) return false;
            exits.append(new Completion(terminator, statement));
        }
        if (!accepted) {
            if (current === null) valid = false;
            else current.valid = false;
        }
        if (form === "If") {
            const action = builder.action(statement);
            const outcome = action?.kind === "Branch" ? action.outcome : "Either";
            branches.append(writes.split(statement));
            if (action?.kind === "Branch" && !applyEdge(writes, headers.types(), action.refinement, true,
                syntax.span(statement), reports)) return false;
            control.advance(terminator !== "Normal", outcome, locals.pendingTruth());
        } else control.advance(terminator !== "Normal", null);
    }
    if (control.live()) {
        if (!writes.complete(syntax, bindings, block, reports)) valid = false;
        if (reports.stopped()) return false;
    }
    if (control.provesFallthrough() && resultKind !== "Void") {
        const annotation = locals.arrow !== null ? syntax.arrowResult(locals.arrow.site) ?? locals.arrow.site
            : syntax.kind(definition) === "Constructor" ? definition : headers.annotation(id);
        const bodySpan = syntax.span(block);
        const end = bodySpan.end();
        if (!reports.report(Finding.fallthrough(new Span(bodySpan.key(), end - 1, end), syntax.span(annotation), resultKind))) return false;
        valid = false;
    }
    return valid;
}
