import { Id } from "../../src/base/id.js";
import { IdList } from "../../src/base/id-list.js";
import { Body, BodyRows } from "../../src/core/body.js";
import type { InstanceKey } from "../../src/core/key.js";
import { type Continuation, type LivePlace, type ReleaseStep, ScopeExit } from "../../src/core/release.js";
import { Facts, OperationFacts, Verified } from "../../src/core/verified.js";
import { rowAt } from "../../src/platform/list.js";
import { Delivery } from "../../src/core/delivery.js";
import { type BodyForm, Closure, Instance, ordinaryForm, sequenceForm, taskForm } from "../../src/core/function.js";
import { ProgramRows } from "../../src/program/program.js";
import { CallSignature, Input } from "../../src/core/signature.js";
import { checked } from "./checked.tsonic.js";
import { move, type mut, type owned, type uint32 } from "../../src/platform/core.js";
import { type Builder, definition, origin, passing, slotAt, typeAt } from "./builder.tsonic.js";
import type { Draft } from "./bodies.tsonic.js";

// Functions. `result` is one more than the position of a slot, or zero.
function signature(builder: mut<Builder>, draft: Draft, type: uint32, mode: uint32): CallSignature {
    let inputs = new IdList<Input>();
    for (let position: uint32 = 0; position < draft.inputSlots.count(); position += 1) {
        const slot = draft.code.slots.at(draft.inputSlots.at(position));
        inputs.append(builder.rows.inputs.add(new Input(slot.type, slot.content)));
    }
    const run = builder.rows.pool.run(inputs);
    return new CallSignature(run, typeAt(type), passing(mode), builder.types.ownedBinding());
}

// The facts of the operations that have none yet: nothing waits, nothing is released, and the operation completes.
export function plainFacts(facts: mut<Facts>, count: uint32): void {
    const releases = facts.pool.run(new IdList<ReleaseStep>());
    const live = facts.pool.run(new IdList<LivePlace>());
    const continuations = facts.pool.run(new IdList<Continuation>());
    while (facts.operations.count() < count) facts.operations.append(new OperationFacts(true, true, releases, live, continuations));
}

function finish(draft: owned<Draft>, result: uint32, rows: ProgramRows): Verified {
    const root = draft.code.block(draft.operations);
    const inputs = draft.code.pool.run(draft.inputSlots);
    const captures = draft.code.pool.run(draft.captureSlots);
    const empty = new BodyRows();
    const code = move(draft.code);
    draft.code = move(empty);
    const body = new Body(move(code), inputs, captures, result === 0 ? null : slotAt(result - 1), root);
    if (!draft.byHand) return checked(move(body), rows);
    const none = new Facts();
    let facts = move(draft.facts);
    draft.facts = move(none);
    const nothing = facts.pool.run(new IdList<ReleaseStep>());
    const live = facts.pool.run(new IdList<LivePlace>());
    const continuations = facts.pool.run(new IdList<Continuation>());
    for (let position: uint32 = 0; position < draft.previous.count(); position += 1) {
        const known = draft.previous.at(position);
        const previous = known === 0 ? nothing : rowAt(draft.runs, known - 1);
        facts.operations.append(new OperationFacts(true, draft.completes.at(position) !== 0, previous, live, continuations));
    }
    plainFacts(facts, body.rows.operations.count());
    while (facts.scopes.count() < body.rows.scopes.count()) facts.scopes.append(facts.pool.run(new IdList<ScopeExit>()));
    return new Verified(move(body), move(facts));
}

function bodyForm(number: uint32): BodyForm {
    if (number === 0) return ordinaryForm;
    return number === 1 ? taskForm : sequenceForm;
}

export function instance(builder: mut<Builder>, draft: owned<Draft>, name: string, result: uint32, type: uint32, mode: uint32): uint32 {
    const form = bodyForm(draft.form);
    const header = signature(builder, draft, type, mode);
    const position = builder.rows.instances.count();
    const named = definition(builder, name);
    const code = finish(move(draft), result, builder.rows);
    builder.rows.instances.append(new Instance(named, form, header, move(code)));
    return position;
}

export function closure(builder: mut<Builder>, draft: owned<Draft>, result: uint32, type: uint32, mode: uint32): uint32 {
    const form = bodyForm(draft.form);
    const header = signature(builder, draft, type, mode);
    const position = builder.rows.closures.count();
    const code = finish(move(draft), result, builder.rows);
    builder.rows.closures.append(new Closure(origin(), form, header, move(code)));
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
