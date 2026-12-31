import type { Source } from "../frame/source.js";
import type { Program } from "@program/rows/program";
import type { ExternalId, ExternalKey } from "@core/storage/key";
import type { Id } from "@base/identity/id";
import { boundReceiver } from "@source/external";
import { type borrow, is } from "@platform/core";
import { rowAt } from "@platform/list";
import { ArrowForm } from "../../tree/type.js";
import { Captured, FunctionValue, JobValue } from "../../tree/expression.js";
import { type Call, type ExpressionKind, FunctionValue as Written } from "@core/bodies/expressions";

import type { mut, uint32 } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Suspension, Use } from "@program/targets/control/events";
import type { Invocation, Target } from "@program/targets/control/bodies";
import type { ClosureKey } from "@core/storage/key";

export function receiverJob(program: Program, id: ExternalId, position: uint32): boolean {
    const bound = program.external(id).rules.input(position).bound;
    return bound !== null && bound.same(boundReceiver);
}

// The bridge takes a function that ends with its receiver as a job, so the call makes the job.
export function jobAt(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    input: uint32,
    value: ExpressionId,
): ExpressionId | null {
    const target: borrow<Target> = call.target.target;
    if (!is<Id<ExternalKey>>(target)) {
        return null;
    }
    const position: uint32 = call.receiver === null ? input : input + 1;
    if (!receiverJob(page.program, target, position)) {
        return null;
    }
    const use = rowAt(call.inputs, input);
    const worker = call.target.scopedWorker;
    if (worker !== null) {
        const facts = page.layout.selection.facts;
        const inputs = page.program.instance(worker).signature.inputs;
        const parameter = page.program.input(page.program.at(inputs, input));
        const delivered = page.layout.arrow(page.program, parameter.type);
        const fails = facts.failures.body(facts.bodies.instance(worker));
        return frame.expression(new JobValue(value, delivered, page.layout.routines.at(worker), fails));
    }
    const item = frame.tree.expressionAt(value);
    const type = page.body.expression(use.expression).type;
    const form = page.layout.arrow(page.program, type);
    if (is<FunctionValue>(item)) {
        return frame.expression(jobEntry(item, false));
    }
    if (is<Captured>(item)) {
        const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(use.expression).kind;
        const closure = is<Written<Use>>(kind) ? kind.functionId : null;
        const changes =
            closure !== null && is<Id<ClosureKey>>(closure)
                ? page.layout.environments.mutates(closure)
                : form.exclusive;
        return frame.expression(new Captured(jobEntry(item.entry, changes), item.name, item.object, item.local));
    }
    return frame.expression(new JobValue(value, form, null, false));
}

function jobEntry(entry: FunctionValue, changes: boolean): FunctionValue {
    const form = new ArrowForm(false, changes ? "exclusive-job" : "job", false, false, false);
    return new FunctionValue(entry.alias, entry.path, entry.arity, entry.effect, form);
}
