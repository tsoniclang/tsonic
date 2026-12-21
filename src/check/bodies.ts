import { checkIndex } from "./indexing.js";
import { ScalarFacts } from "../evaluate/constants.js";
import { checkCount } from "./arithmetic.js";
import { Demand, Expansion, Initializer, type Witness } from "./preparation.js";
import { prepareHeader } from "./static-inputs.js";
import { ModuleValues } from "./module-constants.js";
import type { DeclarationId } from "../model/ids.js";
import { checkMember } from "../signatures/interfaces.js";
import { applicationInstance, prepareInstance, linkRoots } from "./specialize.js";
import type { Bindings } from "../binding/scopes.js";
import { Finding, type Reports } from "../model/issues.js";
import { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { applyEdge } from "./refinement.js";
import { Repetition } from "./loops.js";
import { Jump } from "./operations.js";
import { Control } from "./control.js";
import { LocalFlow } from "./locals.js";
import { Initialization, type Split } from "./initialization.js";
import { checkStatement } from "./expressions.js";
import { type Bodies, BodyBuilder, CheckedBody, Completion, ScopeExits } from "./contexts.js";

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

function prepareBody(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    id: DeclarationId, reports: mut<Reports>): boolean {
    const mark = builder.mark();
    const requirements = headers.mark();
    const findings = reports.bodyCheckpoint();
    const body = checkBody(syntax, bindings, headers, builder, id, reports);
    if (reports.stopped()) return false;
    if (builder.preparation.pending()) {
        const block = bindings.blockNode(bindings.blockScope(id));
        const end = syntax.subtreeEnd(block);
        if (!reports.admitWork("bodies", end - block.index(), syntax.span(block))) return false;
        builder.rewind(mark, block.index(), end);
        headers.rewind(requirements);
        reports.abandonBody(findings);
        return true;
    }
    if (body === null) return true;
    builder.complete(id, body, !syntax.isTemplate(id.index()));
    return true;
}

function checkBody(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    id: DeclarationId, reports: mut<Reports>): CheckedBody | null {
    const definition = bindings.definition(id);
    const constructor = syntax.kind(definition) === "Constructor";
    const annotation = constructor ? null : headers.annotation(id);
    const scope = bindings.blockScope(id);
    const block = bindings.blockNode(scope);
    const parent = bindings.parent(id);
    const writes = new Initialization(constructor ? parent : null, syntax);
    const result = headers.resultType(id);
    const resultKind = headers.types().kind(result);
    const control = new Control(syntax, block);
    const locals = new LocalFlow(writes);
    let exits = new List<Completion>();
    const loops = new List<Repetition>();
    let retry: Repetition | null = null;
    const ranges = new List<ScopeExits | null>();
    const branches = new List<Split>();
    let valid = true;
    while (true) {
        const point = control.point();
        if (point === "End") break;
        if (point === "Open") {
            const loop: Repetition = retry ?? new Repetition(control.statement(), exits);
            retry = null;
            if (!loop.start(syntax, bindings, headers, id, control, builder, locals, ranges, reports)) return null;
            loops.append(loop);
            exits = loop.exits;
            continue;
        }
        if (point === "Back") {
            const loop = loops.pop();
            const outcome = loop.finish(syntax, bindings, headers, id, control, builder, locals, ranges, reports);
            if (outcome === null) return null;
            exits = loop.previous;
            if (outcome === "Repeat") retry = loop;
            else if (!loop.valid) {
                if (loops.count() === 0) valid = false;
                else loops.at(loops.count() - 1).valid = false;
            }
            continue;
        }
        if (point === "Enter") {
            ranges.append(null);
            control.enter(exits.count());
            continue;
        }
        if (point === "Leave") {
            const closed = control.leave();
            if (control.live() && !writes.leaveScope(syntax, closed.node, reports)) {
                if (reports.stopped()) return null;
                if (loops.count() === 0) valid = false;
                else loops.at(loops.count() - 1).valid = false;
            }
            const slot = bindings.scopeOf(closed.node).index() - scope.index();
            ranges.replace(slot, new ScopeExits(closed.node, closed.first, exits, control.live()));
            continue;
        }
        if (point === "Alternate") {
            const split = branches.at(branches.count() - 1);
            if (!writes.alternate(split, control.live(), syntax.span(control.selection()), reports)) return null;
            const action = builder.action(control.selection());
            if (action?.kind === "Branch" && !applyEdge(writes, headers.types(), action.refinement, false,
                syntax.span(control.selection()), reports)) return null;
            control.alternate();
            continue;
        }
        if (point === "Join") {
            if (!writes.join(branches.pop(), control.thenContinues(), control.live(), headers.types(), syntax.span(control.selection()), reports)) return null;
            control.join();
            continue;
        }
        const statement = control.statement();
        const form = syntax.kind(statement);
        const current = loops.count() === 0 ? null : loops.at(loops.count() - 1);
        if (form === "Break" || form === "Continue") {
            if (current === null) {
                if (!reports.report(Finding.simple("LOOP01", syntax.span(statement)))) return null;
                valid = false;
            } else {
                builder.decide(statement, new Jump(form, headers.types().primitive("Void"), current.node));
                if (control.live()) {
                    if (!writes.holes.complete(syntax.loopBody(current.node), syntax.span(statement), reports)) {
                        if (reports.stopped()) return null;
                        current.valid = false;
                    }
                    const jump = new Completion(form, statement);
                    exits.append(jump);
                    if (!current.transfer(syntax, headers, locals, jump, reports)) return null;
                }
                control.jump(form);
            }
            control.advance(true, null);
            continue;
        }
        writes.enter(control.live());
        const completion = checkStatement(syntax, bindings, headers, id, builder, statement, locals, reports);
        if (reports.stopped() || builder.preparation.pending()) return null;
        let accepted = completion !== null;
        const terminator = completion ?? (form === "Return" ? "Return" : "Normal");
        if (control.live() && terminator !== "Normal") {
            if (terminator === "Return" && ((accepted && !writes.holes.complete(block, syntax.span(statement), reports))
                || !writes.complete(syntax, bindings, statement, reports))) accepted = false;
            if (reports.stopped()) return null;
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
                syntax.span(statement), reports)) return null;
            control.advance(terminator !== "Normal", outcome);
        } else control.advance(terminator !== "Normal", null);
    }
    if (control.live()) {
        if (!writes.complete(syntax, bindings, block, reports)) valid = false;
        if (reports.stopped()) return null;
    }
    if (control.live() && resultKind !== "Void") {
        const bodySpan = syntax.span(block);
        const end = bodySpan.end();
        if (!reports.report(Finding.fallthrough(new Span(bodySpan.key(), end - 1, end), syntax.span(annotation ?? definition), resultKind))) return null;
        valid = false;
    }
    return valid ? new CheckedBody(id, definition, scope, headers.callableType(id), result, ranges) : null;
}
