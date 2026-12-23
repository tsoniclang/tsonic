import type { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Body, BodyRows } from "../core/body.js";
import { Test } from "../core/compute.js";
import { type Constant, StaticConstant } from "../core/constant.js";
import { ClosureKey, type ExternalId, type InstanceId } from "../core/key.js";
import { Leave, Scope } from "../core/control.js";
import type { Operation, OperationRow } from "../core/operation.js";
import type { Run } from "../core/run.js";
import type { Facts, OperationFacts, Verified } from "../core/verified.js";
import { blocksOf, suspends } from "../core/walk.js";
import type { Reports } from "../diagnostics/reports.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Span } from "../source/span.js";
import { kindBoolean } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import type { TypeId } from "../types/type-rows.js";
import type { Scalar } from "../types/value.js";
import { canFail, neverCompletes } from "./active.js";
import { type Codes, type Part, select } from "./part.js";
import { Division, type Question, undecided } from "./question.js";

// The verified bodies of a function and of its arrows. Verification takes them from the end, so the last one comes first.
export class GroupCode {
    private codes: List<Verified>;

    constructor(codes: owned<List<Verified>>) { this.codes = move(codes); }

    count(): uint32 { return rowCount(this.codes); }
    at(position: uint32): borrow<Verified, this> { return rowAt(this.codes, this.count() - 1 - position); }

    // The function first, then each arrow.
    take(this: mut<GroupCode>): Verified { return popRow(this.codes); }
}

// A declared function as a value of a function type.
export class Conversion implements ImplicitlyCopyable {
    readonly target: InstanceId | ExternalId;
    readonly type: TypeId;
    readonly site: Span;

    constructor(target: InstanceId | ExternalId, type: TypeId, site: Span) {
        this.target = target;
        this.type = type;
        this.site = site;
    }
}

// The closures and the constants of a group in the graph of the templates.
export class Range implements ImplicitlyCopyable {
    readonly closures: uint32;
    readonly constants: Run<Constant>;
    readonly conversions: Run<Conversion>;

    constructor(closures: uint32, constants: Run<Constant>, conversions: Run<Conversion>) {
        this.closures = closures;
        this.constants = constants;
        this.conversions = conversions;
    }
}

// Without closed types only the constants answer.
class Unasked implements Question {
    constructor() {}
    closed(): boolean { return false; }
    test(this: mut<Unasked>, _rows: BodyRows, _row: Test, _left: TypeId | null, _reports: mut<Reports>): Division | null {
        return new Division(undecided, null, null);
    }

    term(this: mut<Unasked>, _term: TypeId, _reports: mut<Reports>): Scalar | null { return null; }
    field(_type: TypeId, _position: uint32): string { return ""; }
    single(this: mut<Unasked>, _type: TypeId, _reports: mut<Reports>): boolean { return false; }
    close(this: mut<Unasked>, _type: TypeId, _reports: mut<Reports>): TypeId | null { return null; }
    union(this: mut<Unasked>, _left: TypeId, _right: TypeId, _reports: mut<Reports>): TypeId | null { return null; }
    common(this: mut<Unasked>, _path: TypeId, end: TypeId, _reports: mut<Reports>): TypeId { return end; }
    admit(_work: uint32, _reports: mut<Reports>): boolean { return true; }
}

// Whether an error can leave the operation, also from a release that it or the end of its scope makes. A scope that control
// never leaves in the template has no exits, and there is nothing to say about it.
function fails(facts: Facts, operation: Operation, known: OperationFacts): boolean {
    if (known.fails || known.spills) return true;
    if (!is<Scope>(operation)) return false;
    const exits = facts.scopes.at(operation.mark);
    for (let i: uint32 = 0; i < exits.count; i += 1) if (facts.exits.at(facts.pool.at(exits, i)).spills) return true;
    return exits.count === 0;
}

// Whether control never gets here in the template. Then only an instance knows an error that leads here.
function unseen(operation: Operation, known: OperationFacts): boolean {
    if (known.fails || known.completes || is<Leave>(operation) || suspends(operation)) return false;
    return rowCount(blocksOf(operation)) === 0;
}

function courseOf(input: Verified): Uint32Vector {
    const count = input.body.rows.operations.count();
    let course = new Uint32Vector(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const id = new Id<OperationRow>(i);
        const known = input.facts.operations.at(id);
        const operation: Operation = input.body.rows.operations.at(id).operation;
        const open = unseen(operation, known);
        const failing: uint32 = open || fails(input.facts, operation, known) ? canFail : 0;
        course.append(open || known.completes ? failing : failing + neverCompletes);
    }
    return move(course);
}

// What the source of a template gave.
class Proved implements Codes {
    private readonly code: GroupCode;
    private readonly known: List<Uint32Vector>;

    constructor(code: owned<GroupCode>) {
        let known = createList<Uint32Vector>();
        for (let position: uint32 = 0; position < code.count(); position += 1) {
            const input: borrow<Verified> = code.at(position);
            const course = courseOf(input);
            appendRow(known, move(course));
        }
        this.code = move(code);
        this.known = move(known);
    }

    count(): uint32 { return this.code.count(); }
    body(position: uint32): borrow<Body, this> { return this.code.at(position).body; }
    course(position: uint32): borrow<Uint32Vector, this> { return rowAt(this.known, position); }
}

// Whether closed types can answer this test.
function asks(types: Types, rows: BodyRows, row: Test): boolean {
    if (row.shape !== null || types.open(rows.places.at(row.place).type)) return true;
    for (let i: uint32 = 0; i < row.arms.count; i += 1) if (types.open(rows.pool.at(row.arms, i))) return true;
    return false;
}

// The question belongs to the types of an instance. What is decided without them is gone already.
export class Template {
    readonly whole: Part;
    readonly range: Range;
    // Whether closed types can decide which blocks run.
    readonly undecided: boolean;

    constructor(types: Types, whole: owned<Part>, constants: Arena<Constant>, range: Range) {
        let open = false;
        for (let i: uint32 = 0; i < whole.references.constants.count(); i += 1) {
            const row = constants.at(whole.references.constants.at(i));
            if (is<StaticConstant>(row) && types.kind(row.type).same(kindBoolean)) open = true;
        }
        for (let i: uint32 = 0; !open && i < whole.count(); i += 1) {
            const rows: borrow<BodyRows> = whole.body(i).rows;
            for (let j: uint32 = 0; !open && j < rows.operations.count(); j += 1) {
                const op = rows.operations.at(new Id<OperationRow>(j)).operation;
                if (is<Test>(op) && asks(types, rows, op)) open = true;
            }
        }
        this.undecided = open;
        this.whole = move(whole);
        this.range = range;
    }

    // Uses the verified bodies up. What verification found out about them does not hold for an instance.
    static of(types: Types, input: owned<GroupCode>, constants: Arena<Constant>, range: Range, reports: mut<Reports>): Template | null {
        let closures = new IdList<ClosureKey>();
        for (let i: uint32 = 1; i < input.count(); i += 1) closures.append(new Id<ClosureKey>(range.closures + i - 1));
        const codes = new Proved(move(input));
        let question = new Unasked();
        const selection = select(question, codes, closures, constants, reports);
        if (selection === null) return null;
        return new Template(types, selection.part(codes, closures, constants, range.constants), constants, range);
    }

    // What an instance contains. Null if it is the whole template, or if the work is refused.
    part<Q extends Question>(question: mut<Q>, constants: Arena<Constant>, reports: mut<Reports>): Part | null {
        if (!this.undecided) return null;
        const whole: borrow<Part> = this.whole;
        const selection = select(question, whole, whole.closures, constants, reports);
        if (selection === null || !selection.changed) return null;
        return selection.part(whole, whole.closures, constants, this.range.constants);
    }
}
