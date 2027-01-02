import type { PairIndex } from "../base/identity/pair-index.js";
import type { BodyStamps } from "../core/bodies/structure.js";
import type { Arena } from "../base/identity/arena.js";
import { Id } from "../base/identity/id.js";
import { IdList } from "../base/identity/list.js";
import type { Body, BodyRows } from "../core/bodies/body.js";
import { Call, EvaluationTarget } from "../core/operations/call.js";
import { OpenCompute, Test } from "../core/operations/compute.js";
import { type Constant, TypeKeyConstant, StaticConstant } from "../core/storage/constant.js";
import { ClosureKey, type ExternalId, type InstanceId } from "../core/storage/key.js";
import type { OperationId, OperationRow } from "../core/operations/operation.js";
import type { Run, DirectRows } from "../core/storage/run.js";
import type { Verified } from "../core/bodies/verified.js";
import type { Ways } from "../core/bodies/ways.js";
import type { Reports } from "../diagnostics/reports.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Span } from "../source/span.js";
import { Choose } from "../core/operations/control.js";
import type { Types } from "../types/formation/formation.js";
import type { TypeId } from "../types/rows/type-rows.js";
import type { Scalar } from "../types/domains/value.js";
import { type Codes, type Part, select } from "./part.js";
import { Division, type Question, undecided } from "./question.js";

// The verified bodies of a function and of its arrows. Verification takes them from the end, so the last one comes first.
export class GroupCode {
    private codes: List<Verified>;
    // One for each body of a template, else empty.
    private readonly known: List<Ways>;

    constructor(codes: owned<List<Verified>>, known: owned<List<Ways>>) {
        this.codes = move(codes);
        this.known = move(known);
    }

    count(): uint32 {
        return rowCount(this.codes);
    }
    at(position: uint32): borrow<Verified, this> {
        return rowAt(this.codes, this.count() - 1 - position);
    }

    ways(position: uint32): borrow<Ways, this> {
        return rowAt(this.known, this.count() - 1 - position);
    }

    // The function first, then each arrow.
    take(this: mut<GroupCode>): Verified {
        return popRow(this.codes);
    }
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
    readonly constants: Run<Constant, DirectRows>;
    readonly conversions: Run<Conversion, DirectRows>;

    constructor(closures: uint32, constants: Run<Constant, DirectRows>, conversions: Run<Conversion, DirectRows>) {
        this.closures = closures;
        this.constants = constants;
        this.conversions = conversions;
    }
}

// Without closed types only the constants answer.
class Unasked implements Question {
    constructor() {}
    closed(): boolean {
        return false;
    }
    test(
        this: mut<Unasked>,
        _rows: BodyRows,
        _id: OperationId,
        _left: TypeId | null,
        _reports: mut<Reports>,
    ): Division | null {
        return new Division(undecided, null, null);
    }

    term(this: mut<Unasked>, _term: TypeId, _reports: mut<Reports>): Scalar | string | null {
        return null;
    }
    field(_type: TypeId, _position: uint32): string {
        return "";
    }
    single(this: mut<Unasked>, _type: TypeId, _reports: mut<Reports>): boolean {
        return false;
    }
    close(this: mut<Unasked>, _type: TypeId, _reports: mut<Reports>): TypeId | null {
        return null;
    }
    union(this: mut<Unasked>, _left: TypeId, _right: TypeId, _reports: mut<Reports>): TypeId | null {
        return null;
    }
    common(this: mut<Unasked>, _path: TypeId, end: TypeId, _reports: mut<Reports>): TypeId {
        return end;
    }
    admit(_work: uint32, _reports: mut<Reports>): boolean {
        return true;
    }
}

// What the source of a template gave.
class Proved implements Codes {
    private readonly code: GroupCode;

    constructor(code: owned<GroupCode>) {
        this.code = move(code);
    }

    count(): uint32 {
        return this.code.count();
    }
    body(position: uint32): borrow<Body, this> {
        return this.code.at(position).body;
    }
    ways(position: uint32): borrow<Ways, this> {
        return this.code.ways(position);
    }
}

// Whether closed types can answer this test.
function asks(types: Types, rows: BodyRows, row: Test): boolean {
    if (row.predicate !== null || types.open(rows.places.at(row.place).type)) {
        return true;
    }
    for (let i: uint32 = 0; i < row.arms.count; i += 1) {
        if (types.open(rows.pool.at(row.arms, i))) {
            return true;
        }
    }
    return false;
}

// Whether closed types can answer a test in these bodies, give a number or prove a calculation. The constants from `first` on belong to them.
export function varies(types: Types, bodies: List<Body>, constants: Arena<Constant>, first: uint32): boolean {
    for (let i = first; i < constants.count(); i += 1) {
        if (is<StaticConstant | TypeKeyConstant>(constants.at(new Id<Constant>(i)))) {
            return true;
        }
    }
    for (let i: uint32 = 0; i < rowCount(bodies); i += 1) {
        const rows: borrow<BodyRows> = rowAt(bodies, i).rows;
        for (let j: uint32 = 0; j < rows.operations.count(); j += 1) {
            const op = rows.operations.at(new Id<OperationRow>(j)).operation;
            if (is<OpenCompute>(op) && op.fails) {
                return true;
            }
            if (is<Test>(op) ? asks(types, rows, op) : is<Call>(op) && is<EvaluationTarget>(op.target)) {
                return true;
            }
        }
    }
    return false;
}

// The question belongs to the types of an instance. What is decided without them is gone already.
export class Template {
    readonly whole: Part;
    readonly range: Range;
    // Whether closed types can decide which blocks run.
    readonly undecided: boolean;

    constructor(types: Types, whole: owned<Part>, constants: Arena<Constant>, range: Range) {
        let hasStatic = false;
        for (let i: uint32 = 0; i < whole.references.constants.count(); i += 1) {
            if (is<StaticConstant>(constants.at(whole.references.constants.at(i)))) {
                hasStatic = true;
                break;
            }
        }
        let open = false;
        for (let i: uint32 = 0; !open && i < whole.count(); i += 1) {
            const rows: borrow<BodyRows> = whole.body(i).rows;
            for (let j: uint32 = 0; !open && j < rows.operations.count(); j += 1) {
                const op = rows.operations.at(new Id<OperationRow>(j)).operation;
                if ((hasStatic && is<Choose>(op)) || (is<Test>(op) && asks(types, rows, op))) {
                    open = true;
                }
            }
        }
        this.undecided = open;
        this.whole = move(whole);
        this.range = range;
    }

    // What an instance contains. Null if it is the whole template, or if the work is refused.
    replay(
        decisions: PairIndex,
        constants: Arena<Constant>,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): Part | null {
        const whole: borrow<Part> = this.whole;
        let question = new Unasked();
        const selection = select(question, whole, whole.closures, constants, reports, decisions);
        if (selection === null) {
            return null;
        }
        return selection.part(whole, whole.closures, constants, this.range.constants, stamps);
    }

    part<Q extends Question>(
        question: mut<Q>,
        constants: Arena<Constant>,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): Part | null {
        if (!this.undecided) {
            return null;
        }
        const whole: borrow<Part> = this.whole;
        const selection = select(question, whole, whole.closures, constants, reports, null);
        if (selection === null || !selection.changed) {
            return null;
        }
        return selection.part(whole, whole.closures, constants, this.range.constants, stamps);
    }
}

// Uses the verified bodies up. What verification found out about them does not hold for an instance.
export function templatePart(
    input: owned<GroupCode>,
    constants: Arena<Constant>,
    range: Range,
    reports: mut<Reports>,
    stamps: mut<BodyStamps>,
): Part | null {
    let closures = new IdList<ClosureKey>();
    for (let i: uint32 = 1; i < input.count(); i += 1) {
        closures.append(new Id<ClosureKey>(range.closures + i - 1));
    }
    const codes = new Proved(move(input));
    let question = new Unasked();
    const selection = select(question, codes, closures, constants, reports, null);
    if (selection === null) {
        return null;
    }
    return selection.part(codes, closures, constants, range.constants, stamps);
}
