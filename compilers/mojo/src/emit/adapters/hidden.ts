import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ClosureId, ClosureKey, DeliveryKey } from "@core/storage/key";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { TypeId } from "@types/rows/type-rows";
import { plainType } from "../../layout/shape.js";
import {
    runtimeKnown,
    runtimePayloadtype,
    runtimeStepblock,
    runtimeStepobject,
    runtimeTakeobject,
} from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { operatorEqual } from "../../tree/operator.js";
import { If, type Statement } from "../../tree/statement.js";
import { applied, runtimeCalls } from "./apply.js";
import { nativeCode, nativeEnd } from "../types/callbacks.js";
import { codeName } from "../types/dispatch.js";
import { ending } from "../releases/ending.js";
import { objectName, captureCount, captureName, captureSlot, environmentType } from "../types/environment.js";
import { binary, type ExpressionId, integer, load, member, method0, shown } from "../frame/expression.js";
import type { Step } from "../releases/stepped.js";
import { valueType, wildcard } from "../types/typing.js";

// step.place().name
function part(step: mut<Step>, name: string): ExpressionId {
    const place = step.place();
    return member(step.link.tree, place, name);
}

// The object in its block: the block is freed after the step of the object.
function object(step: mut<Step>, statements: mut<IdList<Statement>>, concrete: TypeId): void {
    const number = step.link.layout.steps.at(concrete);
    const given = part(step, objectName);
    if (number !== null) {
        const list = step.list();
        const stored = valueType(step.link, concrete);
        let place = given;
        if (wildcard(step.link, stored)) {
            const pointer = applied(step.link, runtimeKnown, stored, given);
            place = load(step.link.tree, pointer, true);
        }
        const after = step.callback(concrete, number, place, runtimePayloadtype);
        let inputs = new IdList<Expression>();
        inputs.append(given);
        inputs.append(list);
        inputs.append(after);
        const call = runtimeCalls(step.link, runtimeStepobject, inputs);
        return step.call(statements, call);
    }
    const form = valueType(step.link, concrete);
    const value = applied(step.link, runtimeTakeobject, form, given);
    const statement = ending(step.link, concrete, value, step.loop);
    statements.append(step.link.tree.addStatement(statement));
}

// An environment: its block is freed after everything in it, and the last capture is released first.
function environment(step: mut<Step>, statements: mut<IdList<Statement>>, id: ClosureId): void {
    const given = part(step, objectName);
    const block = step.list();
    let inputs = new IdList<Expression>();
    inputs.append(given);
    inputs.append(block);
    const freed = runtimeCalls(step.link, runtimeStepblock, inputs);
    step.call(statements, freed);
    const form = environmentType(step.link, id);
    let stepped = false;
    for (let position: uint32 = 0; position < captureCount(step.link, id); position += 1) {
        const slot = captureSlot(step.link, id, position);
        const type = slot.type;
        if (!slot.content.owned() || (plainType(step.link.program, type) && !step.link.layout.releasing.has(type))) {
            continue;
        }
        const numbered = step.link.layout.steps.at(type) !== null;
        if (!numbered && stepped && step.link.layout.releasing.has(type)) {
            throw new Error("Expected steps for each planned capture");
        }
        if (numbered) {
            stepped = true;
        }
        const from = part(step, objectName);
        const pointer = applied(step.link, runtimeKnown, form, from);
        const all = load(step.link.tree, pointer, true);
        const field = member(step.link.tree, all, captureName(position));
        if (step.link.layout.environments.kept(id, position)) {
            const present = method0(step.link.tree, field, "there");
            let inside = new IdList<Statement>();
            if (numbered) {
                // Keep the address stable until the release stack frees the block.
                const at = shown(step.link.tree, field, "at");
                step.end(inside, type, at);
            } else {
                const value = method0(step.link.tree, field, "take");
                const end = ending(step.link, type, value, step.loop);
                inside.append(step.link.tree.addStatement(end));
            }
            const guard = new If(present, step.link.tree.block(inside), null);
            statements.append(step.link.tree.addStatement(guard));
        } else {
            step.end(statements, type, field);
        }
    }
}

function branch(step: mut<Step>, result: mut<IdList<Statement>>, number: uint32, inside: IdList<Statement>): void {
    const code = part(step, codeName);
    const wanted = integer(step.link.tree, number);
    const test = binary(step.link.tree, operatorEqual, code, wanted);
    const yes = step.link.tree.block(inside);
    result.append(step.link.tree.addStatement(new If(test, yes, null)));
}

// The step of a function type or of an interface: one branch for each object in a block.
export function hidden(step: mut<Step>): IdList<Statement> {
    const rows = step.link.names.callables.of(step.type);
    let result = new IdList<Statement>();
    for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
        const row = rowAt(rows, position);
        const target = row.target;
        let inside = new IdList<Statement>();
        if (is<Id<ClosureKey>>(target)) {
            if (captureCount(step.link, target) !== 0) {
                environment(step, inside, target);
            }
        } else if (is<Id<DeliveryKey>>(target) && step.link.names.callables.owns(target)) {
            const concrete = step.link.program.delivery(target).concrete;
            object(step, inside, concrete);
        }
        if (inside.count() === 0) {
            continue;
        }
        branch(step, result, row.number, inside);
    }
    if (step.link.layout.outside.gives(step.type)) {
        let inside = new IdList<Statement>();
        const object = part(step, objectName);
        const loop = step.link.layout.releaseLooped(step.type) ? step.loop : null;
        nativeEnd(step.link, step.type, object, loop, inside);
        branch(step, result, nativeCode, inside);
    }
    return move(result);
}
