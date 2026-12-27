import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { Body, BodyRows, Result } from "../../../src/core/bodies/body.js";
import type { InstanceKey } from "../../../src/core/storage/key.js";
import { type Continuation, type LivePlace, ScopeExit } from "../../../src/core/bodies/release.js";
import { Facts, OperationFacts, Outcome, Verified } from "../../../src/core/bodies/verified.js";
import { Delivery } from "../../../src/core/storage/delivery.js";
import { Application, asyncSequenceForm, type BodyForm, Closure, Instance, ordinaryForm, sequenceForm, taskForm } from "../../../src/core/bodies/function.js";
import { ProgramRows } from "../../../src/program/rows/program.js";
import { Run } from "../../../src/core/storage/run.js";
import { CallSignature, Input } from "../../../src/core/storage/signature.js";
import { checked } from "./checked.tsonic.js";
import { move, type mut, type owned, type uint32 } from "../../../src/platform/core.js";
import { type Builder, definition, origin, passing, slotAt, typeAt } from "./builder.tsonic.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";
import type { Draft } from "./bodies.tsonic.js";
import { listAt } from "./releases.tsonic.js";

// Functions. `result` is one more than the position of a slot, or zero.
export function functionResult(type: uint32, mode: uint32): Result { return new Result(typeAt(type), passing(mode)); }

function signature(builder: mut<Builder>, draft: Draft, output: Result): CallSignature {
    let inputs = new IdList<Input>();
    for (let position: uint32 = 0; position < draft.inputSlots.count(); position += 1) {
        const slot = draft.code.slots.at(draft.inputSlots.at(position));
        inputs.append(builder.rows.inputs.add(new Input(slot.type, slot.content)));
    }
    const run = builder.rows.pool.run(inputs);
    return new CallSignature(run, false, output.type, output.content, builder.types.ownedBinding());
}

// The facts of the operations that have none yet: nothing waits, nothing is released, and the operation completes.
export function plainFacts(facts: mut<Facts>, count: uint32): void {
    const live = facts.pool.run(new IdList<LivePlace>());
    const continuations = facts.pool.run(new IdList<Continuation>());
    while (facts.operations.count() < count) {
        facts.operations.append(new OperationFacts(new Outcome(true, true, true, false), null, live, continuations));
        facts.spare.append(false);
    }
}

// The rows that the test has written, as a body. They are no longer in the draft.
export function written(code: owned<BodyRows>, draft: Draft, result: uint32): Body {
    const root = code.block(draft.operations);
    const inputs = code.pool.run(draft.inputSlots);
    const captures = code.pool.run(draft.captureSlots);
    const slot = result === 0 ? null : code.slots.at(slotAt(result - 1));
    const given = slot === null ? null : new Result(slot.type, slot.content);
    return new Body(move(code), inputs, captures, given, root);
}

function finish(draft: owned<Draft>, result: uint32, rows: ProgramRows): Verified {
    const empty = new BodyRows();
    const code = move(draft.code);
    draft.code = move(empty);
    const body = written(move(code), draft, result);
    if (!draft.byHand) return checked(move(body), rows, null);
    const none = new Facts();
    let facts = move(draft.facts);
    draft.facts = move(none);
    const live = facts.pool.run(new IdList<LivePlace>());
    const continuations = facts.pool.run(new IdList<Continuation>());
    for (let position: uint32 = 0; position < draft.previous.count(); position += 1) {
        const previous = listAt(draft.previous.at(position));
        facts.operations.append(new OperationFacts(new Outcome(true, true, draft.completes.at(position) !== 0, false), previous, live, continuations));
        facts.spare.append(false);
    }
    plainFacts(facts, body.rows.operations.count());
    while (facts.scopes.count() < body.rows.scopes.count()) facts.scopes.append(facts.pool.run(new IdList<ScopeExit>()));
    return new Verified(move(body), move(facts));
}

function bodyForm(number: uint32): BodyForm {
    if (number === 0) return ordinaryForm;
    if (number === 1) return taskForm;
    return number === 2 ? sequenceForm : asyncSequenceForm;
}

export function instance(builder: mut<Builder>, draft: owned<Draft>, name: string, result: uint32, output: Result): uint32 {
    const form = bodyForm(draft.form);
    const header = signature(builder, draft, output);
    const position = builder.rows.instances.count();
    const named = definition(builder, name);
    const code = finish(move(draft), result, builder.rows);
    builder.rows.instances.append(new Instance(named, new Application(null, new Run<TypeRow>(0, 0)), form, header, move(code)));
    return position;
}

export function closure(builder: mut<Builder>, draft: owned<Draft>, result: uint32, type: uint32, mode: uint32): uint32 {
    const form = bodyForm(draft.form);
    const header = signature(builder, draft, functionResult(type, mode));
    const position = builder.rows.closures.count();
    const code = finish(move(draft), result, builder.rows);
    builder.rows.closures.append(new Closure(new Id<InstanceKey>(0), origin(), form, header, move(code)));
    return position;
}

export function member(builder: mut<Builder>, instance: uint32): void { builder.functions.append(new Id<InstanceKey>(instance)); }

export function delivery(builder: mut<Builder>, concrete: uint32, seen: uint32): uint32 {
    const functions = builder.rows.pool.run(builder.functions);
    builder.functions.clear();
    const position = builder.rows.deliveries.count();
    builder.rows.deliveries.append(new Delivery(typeAt(concrete), typeAt(seen), functions));
    return position;
}
