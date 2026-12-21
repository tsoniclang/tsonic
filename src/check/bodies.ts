import { checkConstants } from "./module-constants.js";
import type { DeclarationId } from "../model/ids.js";
import { specialize } from "./specialize.js";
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
    const builder = new BodyBuilder(syntax.count());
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
        if (kind === "Class" || kind === "Interface" || kind === "Requirement" || kind === "Field" || kind === "TypeAlias") {
            builder.typeDeclaration(syntax, id, definition, bindings.extent(id), headers.resolved(id));
            continue;
        }
        const annotation = kind === "Constructor" ? null : headers.annotation(id);
        const scope = bindings.blockScope(id);
        const block = bindings.blockNode(scope);
        builder.begin(syntax, id, definition, annotation, block, bindings.extent(id));
    }
    if (constants.count() !== 0 && !checkConstants(syntax, bindings, headers, builder, constants, reports)) return null;
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        if (!builder.needsBody(id) || !headers.resolved(id)) continue;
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
            if (reports.stopped()) return null;
            let accepted = completion !== null;
            const terminator = completion ?? (form === "Return" ? "Return" : "Normal");
            if (control.live() && terminator !== "Normal") {
                if (terminator === "Return" && !writes.complete(syntax, bindings, statement, reports)) accepted = false;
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
        if (!valid) continue;
        const executable = !syntax.isTemplate(id.index());
        if (executable && !reports.admitInstance(syntax.span(bindings.nameNode(id)))) return null;
        builder.complete(id, new CheckedBody(id, definition, scope, headers.callableType(id), result, ranges), executable);
    }
    if (!headers.finishDomains(reports)) return null;
    if (!reports.hasErrors() && !specialize(syntax, bindings, headers, builder, reports)) {
        if (reports.stopped()) return null;
        if (!reports.hasErrors()) throw new Error("Unresolved body demand");
    }
    if (!headers.finishStorage(bindings, reports)) return null;
    builder.outsideDeclarations(syntax.count());
    return builder.finish();
}
