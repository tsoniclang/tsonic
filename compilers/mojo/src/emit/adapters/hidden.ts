import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ClosureId, ClosureKey, DeliveryKey } from "@core/storage/key";
import { is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { TypeId } from "@types/rows/type-rows";
import { plainType } from "../../layout/shape.js";
import { runtimeKnown } from "../../runtime/catalog.js";
import { operatorEqual } from "../../tree/operator.js";
import { If, type Statement } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";
import { applied } from "./apply.js";
import { nativeCode, nativeEnd } from "../types/callbacks.js";
import { codeName } from "../types/dispatch.js";
import { objectName, captureCount, captureName, captureSlot, environmentType } from "../types/environment.js";
import { binary, type ExpressionId, integer, load, member, method0, shown } from "../frame/expression.js";
import { Blocks, type Step } from "../releases/step.js";
import { valueType } from "../types/typing.js";

// known[T](value.object)[]
function object(step: mut<Step>, form: Id<Type>): ExpressionId {
    const given = step.part(objectName);
    const pointer = applied(step.link, runtimeKnown, form, given);
    return load(step.link.tree, pointer, true);
}

// The object in its block: the block is freed after the step of the object.
function delivered(step: mut<Step>, statements: mut<IdList<Statement>>, concrete: TypeId): void {
    const block = step.part(objectName);
    step.free(statements, block);
    const form = valueType(step.link, concrete);
    const place = object(step, form);
    step.end(statements, place);
}

// An environment: the last capture ends first, and its block is freed after the first one.
function environment(step: mut<Step>, id: ClosureId): IdList<Statement> {
    let blocks = new Blocks();
    const form = environmentType(step.link, id);
    let ends = new IdList<Statement>();
    for (let position = captureCount(step.link, id); position > 0; position -= 1) {
        const slot = captureSlot(step.link, id, position - 1);
        const type = slot.type;
        const planned = step.link.layout.ended(type);
        if (!slot.content.owned() || (plainType(step.link.program, type) && !planned)) {
            continue;
        }
        // Each capture that can wait or fail stands in a block of its own.
        if (ends.count() !== 0) {
            transfer(ends, blocks.current());
            blocks.close(step.link);
        }
        const all = object(step, form);
        const field = member(step.link.tree, all, captureName(position - 1));
        if (!step.link.layout.environments.kept(id, position - 1)) {
            step.end(ends, field);
            continue;
        }
        const present = method0(step.link.tree, field, "there");
        let inside = new IdList<Statement>();
        // Keep the address stable until the traversal frees the block.
        const at = shown(step.link.tree, field, "at");
        step.end(inside, at);
        const guard = new If(present, step.link.tree.block(inside), null);
        ends.append(step.link.tree.addStatement(guard));
    }
    const block = step.part(objectName);
    step.free(blocks.current(), block);
    transfer(ends, blocks.current());
    return blocks.finish(step);
}

function transfer(from: mut<IdList<Statement>>, to: mut<IdList<Statement>>): void {
    for (let i: uint32 = 0; i < from.count(); i += 1) {
        to.append(from.at(i));
    }
    from.clear();
}

function branch(step: mut<Step>, result: mut<IdList<Statement>>, number: uint32, inside: IdList<Statement>): void {
    const code = step.part(codeName);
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
                inside = environment(step, target);
            }
        } else if (is<Id<DeliveryKey>>(target) && step.link.names.callables.owns(target)) {
            const concrete = step.link.program.delivery(target).concrete;
            delivered(step, inside, concrete);
        }
        if (inside.count() !== 0) {
            branch(step, result, row.number, inside);
        }
    }
    if (step.link.layout.outside.gives(step.type)) {
        let inside = new IdList<Statement>();
        const object = step.part(objectName);
        const loop = step.link.layout.releaseLooped(step.type) ? step.loop() : null;
        nativeEnd(step.link, step.type, object, loop, inside);
        branch(step, result, nativeCode, inside);
    }
    return move(result);
}
