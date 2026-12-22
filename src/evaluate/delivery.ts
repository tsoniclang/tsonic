import { issueCONST03 } from "../diagnostics/codes.js";
import { actConstantRead, actLocalCopy, actLocalRead } from "../check/action-kinds.js";
import type { BodyBuilder } from "../check/contexts.js";
import { type NodeId } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import { move, Error, type mut, type owned } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { runtime, thrownError, type RuntimeValue } from "../types/value.js";
import { failure, propagate } from "./continuations.js";
import { scalarBytes, temporaryCount } from "./operands.js";
import { drain } from "./release.js";
import { publishValue } from "./storage.js";
import { Fact } from "./facts.js";
import type { Evaluation } from "./evaluation.js";
import type { ScalarFacts } from "./constants.js";

export function deliver(facts: mut<ScalarFacts>, syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, reports: mut<Reports>,
    run: mut<Evaluation>, delivered: owned<RuntimeValue | null>, request: NodeId | null): boolean {
    let value = delivered;
    const depth = run.stack.count();
    const readsConstant = run.stack.readsConstant();
    let frame = run.stack.edit();
    const frameNode = frame.node;
    const task = drain(syntax, run.calls, run.temporaries, frame, reports);
    if (reports.stopped()) return false;
    if (task !== null) {
        if (!reports.admitEvaluationBytes(frame.site, scalarBytes)) return false;
        frame.deferResult(value);
        run.stack.schedule(move(task));
        return true;
    }
    if (request !== null && value !== null && (depth === 1 || readsConstant)) {
        const published = publishValue(run.calls.products, builder.output.constants, value, frame.site, frame.active, reports);
        if (published === null) {
            failure(syntax, request, frameNode, run.stack, issueCONST03, reports);
            return false;
        }
        value = runtime(published);
    }
    const finished = run.stack.pop(run.calls);
    if (depth === 1) {
        run.result = Fact.completed(value);
        return true;
    }
    const throwing = run.stack.throwSite();
    if (throwing !== null) {
        if (request === null) throw new Error("Missing checked throw request");
        return propagate(syntax, headers.editTypes(), request, throwing, run.stack, run.calls,
            temporaryCount(run.temporaries), thrownError(value), reports);
    }
    if (run.stack.releasing()) {
        let parent = run.stack.cleanup();
        if (parent.invocation === null) throw new Error("Invalid hook delivery");
        parent.invocation.receive(value, finished.cell);
    } else {
        let parent = run.stack.edit();
        if (parent.role.same(actConstantRead)) {
            const read = builder.decision(parent.node);
            if (!read.kind.same(actConstantRead)) throw new Error("Missing constant input");
            const declaration = builder.output.ops.constantRead.get(read).declaration;
            builder.preparation.answered(declaration);
        }
        if (readsConstant || parent.role.same(actLocalRead) || parent.role.same(actLocalCopy)) {
            facts.remember(finished.node, Fact.completed(value));
        }
        if (finished.forwarded !== null && finished.demand.owning()) {
            if (run.temporaries === null) throw new Error("Missing temporary handoff");
            parent.handoff(run.temporaries, finished.forwarded);
        }
        parent.take(run.calls, value, finished.cell, finished.demand);
    }
    return true;
}
