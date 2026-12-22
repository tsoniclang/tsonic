import { legacyIsTemplate } from "../syntax/legacy.js";
import { chargeSpecialization } from "../diagnostics/dimensions.js";
import { issueCONST02, issueCONST03 } from "../diagnostics/codes.js";
import { activeExpansion, failedExpansion, queuedExpansion } from "../check/instances.js";
import { Application } from "../check/preparation.js";
import type { BodyBuilder } from "../check/contexts.js";
import { type InstanceId } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import { move, Error, type mut } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { failure, propagate } from "./continuations.js";
import { frameBytes, temporaryCount, valueInput } from "./operands.js";
import { eligible } from "./eligibility.js";
import { Frame } from "./frame.js";
import { leave } from "./release.js";
import type { Evaluation } from "./evaluation.js";

export function advanceCleanup(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, run: mut<Evaluation>,
    reports: mut<Reports>, request: NodeId | null, resumable: boolean): boolean | null {
    let frame = run.stack.cleanup();
    const frameNode = frame.node;
    if (request === null) throw new Error("Release in ordinary fact query");
    let child: NodeId | null = null;
    const hook = frame.hook();
    if (hook !== null) {
        const body = builder.checkedBody(hook);
        if (body === null) {
            builder.preparation.need(syntax, hook, frame.node, reports, null);
            if (reports.stopped() || !builder.preparation.pending()) return null;
            return run.suspend(resumable, builder, reports);
        }
        if (frame.invocation === null) {
            let instance: InstanceId | null = null;
            if (legacyIsTemplate(syntax, hook.position)) {
                if (!reports.admitWork(chargeSpecialization, 1, syntax.span(frame.node))) return null;
                const receiver = frame.receiverType();
                const key = headers.types().sequence(null, receiver);
                instance = key === null ? null : builder.output.instances.find(hook, key);
                const state = builder.output.instances.state(instance);
                if (state.same(activeExpansion)) return failure(syntax, request, frameNode, run.stack, issueCONST02, reports);
                if (state.same(failedExpansion)) return null;
                if (state.same(queuedExpansion)) {
                    const signature = headers.callableType(syntax, hook);
                    builder.preparation.requireApplication(new Application(hook, receiver, null, signature, frame.node, instance));
                    return run.suspend(resumable, builder, reports);
                }
            }
            if (!frame.enter(run.calls, instance, reports)) return null;
        }
        child = frame.next(run.calls, syntax, builder, body.body(), reports);
        if (reports.stopped()) return null;
    }
    if (builder.preparation.pending()) return run.suspend(resumable, builder, reports);
    if (frame.invocation !== null && frame.invocation.release !== null) {
        const active = frame.depth();
        const task = leave(syntax, run.calls, frame.site, active, frame.invocation, reports);
        if (reports.stopped()) return null;
        if (task !== null) run.stack.schedule(move(task));
    } else if (child !== null) {
        if (frame.invocation === null) throw new Error("Missing release invocation");
        const id = frame.invocation.id;
        const site = reports.induced(syntax.span(child), frame.site);
        if (!reports.admitOperation(site)) return null;
        const action = builder.decision(child);
        const specialization = run.calls.at(id).specialization;
        if (!eligible(builder.output.ops, syntax, headers.types(), action, true, true, builder.output.instances, specialization)) {
            return failure(syntax, request, child, run.stack, issueCONST03, reports);
        }
        const active = frame.depth();
        if (!reports.admitEvaluation(site, active, frameBytes)) return null;
        const input = new Frame(builder.output.ops, run.calls, child, action, true, site, false, active + 1, id, specialization,
            valueInput, temporaryCount(run.temporaries));
        run.stack.push(move(input));
    } else {
        const error = frame.invocation === null ? null : frame.invocation.takeFailure();
        if (error !== null) {
            const site = frame.node;
            if (!propagate(syntax, headers.editTypes(), request, site, run.stack, run.calls,
                temporaryCount(run.temporaries), error, reports)) return null;
        } else {
            const task = frame.descend(syntax, run.calls, reports);
            if (reports.stopped()) return null;
            if (task === null) run.stack.finishCleanup(run.calls);
            else run.stack.schedule(move(task));
        }
    }
    return true;
}
