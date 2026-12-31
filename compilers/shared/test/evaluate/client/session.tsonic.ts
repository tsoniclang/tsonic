import { Id } from "../../../src/base/identity/id.js";
import {
    AbsentConstant,
    AggregateConstant,
    CallableConstant,
    type Constant,
    type ConstantId,
    FilledConstant,
    ScalarConstant,
    TextConstant,
} from "../../../src/core/storage/constant.js";
import type { InstanceId, InstanceKey } from "../../../src/core/storage/key.js";
import {
    Account,
    resourceBytes,
    resourceFrames,
    resourceSteps,
    type Shortage,
} from "../../../src/evaluate/state/account.js";
import { Machine } from "../../../src/evaluate/state/machine.js";
import {
    Escaped,
    NeededConstant,
    NeededInstance,
    type Outcome,
    Produced,
    Prohibited,
    Refused,
} from "../../../src/evaluate/state/outcome.js";
import { constantOf, MutableStorage } from "../../../src/evaluate/control/result.js";
import { run } from "../../../src/evaluate/control/run.js";
import type { TrailId } from "../../../src/evaluate/state/value.js";
import { Error, is, move, type mut, type origins, type owned, type uint32 } from "../../../src/platform/core.js";
import { Writer } from "../../../src/program/evaluation/values.js";
import type { Builder } from "./builder.tsonic.js";
import { ClosedSource, DeferredEntry } from "./closed.tsonic.js";

// One evaluation as Node drives it.
export class Session {
    builder: Builder;
    entry: InstanceId | DeferredEntry;
    machine: Machine;
    account: Account;
    outcome: Outcome | null;
    constant: ConstantId | null;

    constructor(builder: owned<Builder>, body: uint32, lazy: boolean, account: owned<Account>) {
        this.builder = move(builder);
        const id = new Id<InstanceKey>(body);
        this.entry = lazy ? new DeferredEntry(id) : id;
        this.machine = new Machine();
        this.account = move(account);
        this.outcome = null;
        this.constant = null;
    }
}

function source(session: Session): origins<ClosedSource, session> {
    return new ClosedSource(session.builder.rows, session.builder.types, session.entry);
}

// Evaluates a function of the program. With `lazy` every function and constant has to be asked for.
export function begin(builder: owned<Builder>, body: uint32, lazy: boolean, account: owned<Account>): Session {
    return new Session(move(builder), body, lazy, move(account));
}
export function createAccount(steps: uint32, frames: uint32, bytes: uint32): Account {
    return new Account(steps, frames, bytes);
}

// Takes something from an account, as the interpreter does. `count` is the number of steps, slots, cells or origins.
export function takes(account: mut<Account>, what: string, count: uint32): boolean {
    if (what === "steps") {
        return account.takeSteps(count);
    }
    if (what === "body") {
        return account.enter(count);
    }
    if (what === "object") {
        return account.takeObject(count);
    }
    return what === "elements" ? account.takeElements(count) : account.takeTrail(count);
}
function resource(shortage: Shortage): string {
    if (shortage.resource.same(resourceSteps)) {
        return "steps";
    }
    if (shortage.resource.same(resourceFrames)) {
        return "frames";
    }
    return shortage.resource.same(resourceBytes) ? "bytes" : "";
}
export function missing(account: Account): string {
    const shortage = account.shortage();
    return shortage === null ? "" : resource(shortage);
}
export function missingCount(account: Account): uint32 {
    const shortage = account.shortage();
    return shortage === null ? 0 : shortage.requested;
}
export function taken(account: Account, what: string): uint32 {
    if (what === "steps") {
        return account.usedSteps();
    }
    return what === "frames" ? account.usedFrames() : account.usedBytes();
}

function label(outcome: Outcome): string {
    if (is<Produced>(outcome)) {
        return "produced";
    }
    if (is<NeededInstance>(outcome)) {
        return "instance";
    }
    if (is<NeededConstant>(outcome)) {
        return "constant";
    }
    if (is<Prohibited>(outcome)) {
        return "prohibited";
    }
    return is<Escaped>(outcome) ? "escaped" : "refused";
}

// Runs to the next outcome and gives its name.
export function go(session: mut<Session>): string {
    const input = new ClosedSource(session.builder.rows, session.builder.types, session.entry);
    const outcome = run(session.machine, input, session.account);
    session.outcome = outcome;
    return label(outcome);
}

// What was asked for. It is ready from now on.
export function provide(session: mut<Session>): uint32 {
    let entry: mut<InstanceId | DeferredEntry> = session.entry;
    if (!is<DeferredEntry>(entry)) {
        throw new Error("All rows are already available");
    }
    const outcome = session.outcome;
    if (is<NeededInstance>(outcome)) {
        entry.instances.append(outcome.instance.position);
        return outcome.instance.position;
    }
    if (!is<NeededConstant>(outcome)) {
        throw new Error("Nothing is needed");
    }
    entry.constants.append(outcome.constant.position);
    return outcome.constant.position;
}

export function usedSteps(session: Session): uint32 {
    return session.account.usedSteps();
}
export function usedFrames(session: Session): uint32 {
    return session.account.usedFrames();
}
export function usedBytes(session: Session): uint32 {
    return session.account.usedBytes();
}

function trailOf(outcome: Outcome | null): TrailId | null {
    if (is<Prohibited>(outcome)) {
        return outcome.trail;
    }
    if (is<Escaped>(outcome)) {
        return outcome.trail;
    }
    return is<Refused>(outcome) ? outcome.trail : null;
}
export function trailCount(session: Session): uint32 {
    const trail = trailOf(session.outcome);
    return trail === null ? 0 : session.machine.trail(trail).count();
}
export function trailAt(session: Session, position: uint32): uint32 {
    const trail = trailOf(session.outcome);
    if (trail === null) {
        throw new Error("There is no trail");
    }
    return session.machine.trail(trail).at(position).node.position;
}
export function fault(session: Session): string {
    const outcome = session.outcome;
    if (is<Escaped>(outcome)) {
        return outcome.fault.label;
    }
    if (is<Refused>(outcome)) {
        return resource(outcome.shortage);
    }
    return "";
}
export function reason(session: Session): string {
    const outcome = session.outcome;
    return is<Escaped>(outcome) ? outcome.text : "";
}
export function requested(session: Session): uint32 {
    const outcome = session.outcome;
    return is<Refused>(outcome) ? outcome.shortage.requested : 0;
}

// Makes the constant of a produced value, and gives the name of the outcome.
export function store(session: mut<Session>): string {
    const produced = session.outcome;
    if (!is<Produced>(produced)) {
        throw new Error("There is no value");
    }
    let writer = new Writer(session.builder.rows, session.builder.types);
    const result = constantOf(session.machine.memory, writer, session.account, produced);
    if (is<Prohibited | MutableStorage>(result)) {
        session.outcome = is<Prohibited>(result) ? result : new Prohibited(null, false, null);
        return "prohibited";
    }
    if (is<Refused>(result)) {
        session.outcome = result;
        return "refused";
    }
    session.constant = result;
    return "stored";
}
export function isValue(session: Session): boolean {
    const produced = session.outcome;
    return is<Produced>(produced) && produced.type !== null;
}
export function stored(session: Session): uint32 {
    const constant = session.constant;
    if (constant === null) {
        throw new Error("There is no constant");
    }
    return constant.position;
}

// Reading a constant.
function at(session: Session, id: uint32): Constant {
    return source(session).value(new Id<Constant>(id));
}
export function form(session: Session, id: uint32): string {
    const row = at(session, id);
    if (is<ScalarConstant>(row)) {
        return "scalar";
    }
    if (is<TextConstant>(row)) {
        return "text";
    }
    if (is<AbsentConstant>(row)) {
        return "absent";
    }
    if (is<AggregateConstant>(row)) {
        return "aggregate";
    }
    return is<FilledConstant>(row) ? "filled" : "function";
}
export function typeOf(session: Session, id: uint32): uint32 {
    const row = at(session, id);
    if (is<ScalarConstant>(row)) {
        return row.type.position;
    }
    if (is<AbsentConstant>(row)) {
        return row.type.position;
    }
    if (is<AggregateConstant>(row)) {
        return row.type.position;
    }
    if (is<FilledConstant>(row)) {
        return row.type.position;
    }
    return is<CallableConstant>(row) ? row.type.position : 0xffff_ffff;
}
export function high(session: Session, id: uint32): uint32 {
    const row = at(session, id);
    return is<ScalarConstant>(row) ? row.value.bits.word2 : 0;
}
export function low(session: Session, id: uint32): uint32 {
    const row = at(session, id);
    return is<ScalarConstant>(row) ? row.value.bits.word3 : 0;
}
export function textOf(session: Session, id: uint32): string {
    const row = at(session, id);
    return is<TextConstant>(row) ? row.value : "";
}
export function partCount(session: Session, id: uint32): uint32 {
    const row = at(session, id);
    if (is<AggregateConstant>(row)) {
        return row.components.count;
    }
    return is<FilledConstant>(row) ? row.changes.count : 0;
}
export function partAt(session: Session, id: uint32, position: uint32): uint32 {
    const row = at(session, id);
    if (is<AggregateConstant>(row)) {
        return source(session).component(row.components, position).position;
    }
    return is<FilledConstant>(row) ? source(session).change(row.changes, position).value.position : 0;
}
export function changeAt(session: Session, id: uint32, position: uint32): uint32 {
    const row = at(session, id);
    return is<FilledConstant>(row) ? source(session).change(row.changes, position).position : 0;
}
