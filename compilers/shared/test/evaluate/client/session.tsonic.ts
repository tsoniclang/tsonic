import { Id } from "../../../src/base/identity/id.js";
import type { IdList } from "../../../src/base/identity/list.js";
import { Uint32Vector } from "../../../src/base/identity/uint32-vector.js";
import {
    AbsentConstant,
    AggregateConstant,
    CallableConstant,
    type ChangedElement,
    type Constant,
    type ConstantId,
    FilledConstant,
    ScalarConstant,
    TextConstant,
} from "../../../src/core/storage/constant.js";
import type { Delivery } from "../../../src/core/storage/delivery.js";
import type { Closure, Instance } from "../../../src/core/bodies/function.js";
import type {
    ClosureId,
    DeliveryId,
    InstanceId,
    InstanceKey,
    ModuleConstantId,
} from "../../../src/core/storage/key.js";
import type { Cleanup, CleanupPart, Field } from "../../../src/core/storage/layout.js";
import type { Run, ProgramPool } from "../../../src/core/storage/run.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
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
import type { ConstantRows, Source } from "../../../src/evaluate/state/source.js";
import type { TrailId } from "../../../src/evaluate/state/value.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../../src/platform/core.js";
import type { Descriptions } from "../../../src/types/rows/described.js";
import type { Quotations } from "../../../src/types/formation/quotations.js";
import type { Types } from "../../../src/types/formation/formation.js";
import type { TypeId } from "../../../src/types/rows/type-rows.js";
import type { Builder } from "./builder.tsonic.js";

// The rows of the test program. What is not marked as ready has to be asked for.
class Rows implements Source, ConstantRows {
    private builder: Builder;
    private body: InstanceId;
    private lazy: boolean;
    private instances: Uint32Vector;
    private constants: Uint32Vector;

    constructor(builder: owned<Builder>, body: uint32, lazy: boolean) {
        this.builder = move(builder);
        this.body = new Id<InstanceKey>(body);
        this.lazy = lazy;
        this.instances = new Uint32Vector(0xffff_ffff);
        this.constants = new Uint32Vector(0xffff_ffff);
    }

    provideInstance(this: mut<Rows>, id: uint32): void {
        this.instances.append(id);
    }
    provideConstant(this: mut<Rows>, id: uint32): void {
        this.constants.append(id);
    }

    private given(list: Uint32Vector, id: uint32): boolean {
        if (!this.lazy) {
            return true;
        }
        for (let position: uint32 = 0; position < list.count(); position += 1) {
            if (list.at(position) === id) {
                return true;
            }
        }
        return false;
    }

    request(): borrow<Verified, this> {
        return this.builder.rows.instances.at(this.body).code;
    }
    operand(): boolean {
        return false;
    }
    ready(instance: InstanceId): boolean {
        return this.given(this.instances, instance.position);
    }
    instance(id: InstanceId): borrow<Instance, this> {
        return this.builder.rows.instances.at(id);
    }
    closure(id: ClosureId): borrow<Closure, this> {
        return this.builder.rows.closures.at(id);
    }
    constant(id: ModuleConstantId): ConstantId | null {
        return this.given(this.constants, id.position) ? this.builder.rows.moduleConstants.at(id).value : null;
    }
    value(id: ConstantId): Constant {
        return this.builder.rows.constants.at(id);
    }
    fieldsOf(type: TypeId): Run<Field, ProgramPool> | null {
        return this.builder.rows.fieldsOf(type);
    }
    shared(type: TypeId): boolean {
        return this.builder.rows.shared(type);
    }
    cleanup(type: TypeId): Cleanup | null {
        return this.builder.rows.cleanup(type);
    }
    delivery(id: DeliveryId): Delivery {
        return this.builder.rows.deliveries.at(id);
    }
    field(run: Run<Field, ProgramPool>, position: uint32): Field {
        return this.builder.rows.fields.at(this.builder.rows.pool.at(run, position));
    }
    part(run: Run<CleanupPart, ProgramPool>, position: uint32): CleanupPart {
        return this.builder.rows.parts.at(this.builder.rows.pool.at(run, position));
    }
    component(run: Run<Constant, ProgramPool>, position: uint32): ConstantId {
        return this.builder.rows.pool.at(run, position);
    }
    change(run: Run<ChangedElement, ProgramPool>, position: uint32): ChangedElement {
        return this.builder.rows.changes.at(this.builder.rows.pool.at(run, position));
    }
    target(delivery: Delivery, position: uint32): InstanceId {
        return this.builder.rows.pool.at(delivery.functions, position);
    }
    className(type: TypeId): string {
        return this.builder.rows.className(type);
    }
    descriptions(): borrow<Descriptions, this> {
        return this.builder.rows.descriptions;
    }
    quotations(): borrow<Quotations, this> {
        return this.builder.types.quoted.rows;
    }
    types(): borrow<Types, this> {
        return this.builder.types;
    }

    addConstant(this: mut<Rows>, row: Constant): ConstantId {
        return this.builder.rows.constants.add(row);
    }
    addChange(this: mut<Rows>, row: ChangedElement): Id<ChangedElement> {
        return this.builder.rows.changes.add(row);
    }
    components(this: mut<Rows>, ids: IdList<Constant>): Run<Constant, ProgramPool> {
        return this.builder.rows.pool.run(ids);
    }
    changes(this: mut<Rows>, ids: IdList<ChangedElement>): Run<ChangedElement, ProgramPool> {
        return this.builder.rows.pool.run(ids);
    }
}

// One evaluation as Node drives it.
export class Session {
    rows: Rows;
    machine: Machine;
    account: Account;
    outcome: Outcome | null;
    constant: ConstantId | null;

    constructor(rows: owned<Rows>, account: owned<Account>) {
        this.rows = move(rows);
        this.machine = new Machine();
        this.account = move(account);
        this.outcome = null;
        this.constant = null;
    }
}

// Evaluates a function of the program. With `lazy` every function and constant has to be asked for.
export function begin(builder: owned<Builder>, body: uint32, lazy: boolean, account: owned<Account>): Session {
    return new Session(new Rows(move(builder), body, lazy), move(account));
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
    const outcome = run(session.machine, session.rows, session.account);
    session.outcome = outcome;
    return label(outcome);
}

// What was asked for. It is ready from now on.
export function provide(session: mut<Session>): uint32 {
    const outcome = session.outcome;
    if (is<NeededInstance>(outcome)) {
        session.rows.provideInstance(outcome.instance.position);
        return outcome.instance.position;
    }
    if (!is<NeededConstant>(outcome)) {
        throw new Error("Nothing is needed");
    }
    session.rows.provideConstant(outcome.constant.position);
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
    const result = constantOf(session.machine.memory, session.rows, session.account, produced);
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
    return session.rows.value(new Id<Constant>(id));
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
        return session.rows.component(row.components, position).position;
    }
    return is<FilledConstant>(row) ? session.rows.change(row.changes, position).value.position : 0;
}
export function changeAt(session: Session, id: uint32, position: uint32): uint32 {
    const row = at(session, id);
    return is<FilledConstant>(row) ? session.rows.change(row.changes, position).position : 0;
}
