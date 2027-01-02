import type { Target } from "../core/operations/call.js";
import type { Pause } from "../core/bodies/links.js";
import type { Field, Element, ThroughLoan, ExpressionKind } from "../core/bodies/expressions.js";
import { ArmValue, Cast, FunctionValue, Projection, SharedField, TypeTest } from "../core/bodies/expressions.js";
import { type Child, OpenScalar, type OpenQuotation } from "../core/bodies/links.js";
import type { BodyStamps } from "../core/bodies/structure.js";
import {
    Atomic,
    cloneOf,
    ListAction,
    MachineTarget,
    Resize,
    Init,
    CompareExchange,
    ReplaceValue,
    successOrder,
} from "../core/operations/machine.js";
import type { Arena } from "../base/identity/arena.js";
import { Id } from "../base/identity/id.js";
import { IdList } from "../base/identity/list.js";
import { PairIndex } from "../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import { type Body, BodyRows, Branch, type TemplatePositions } from "../core/bodies/body.js";
import { ArrayBuild, ArrayFill, Begin, InterfaceBuild, Quoted, Widen } from "../core/operations/build.js";
import { Call, CopyTarget, EvaluationTarget, openTarget, RequirementTarget } from "../core/operations/call.js";
import { OpenCompute, Test } from "../core/operations/compute.js";
import {
    AbsentConstant,
    CallableConstant,
    type Constant,
    ScalarConstant,
    TypeKeyConstant,
    StaticConstant,
    TextConstant,
} from "../core/storage/constant.js";
import {
    type ClosureKey,
    type DeliveryKey,
    type ExternalId,
    ExternalKey,
    type InstanceId,
    InstanceKey,
} from "../core/storage/key.js";
import type { OperationId, OperationRow } from "../core/operations/operation.js";
import type { Origin } from "../core/storage/origin.js";
import { type MemberField, type Place, type Step, stepType } from "../core/storage/place.js";
import type { Run, DirectRows } from "../core/storage/run.js";
import type { Slot } from "../core/storage/slot.js";
import { Borrow, Write } from "../core/operations/transfer.js";
import { Ways } from "../core/bodies/ways.js";
import type { Reports } from "../diagnostics/reports.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../platform/list.js";
import { OpenNumber } from "../types/builtins/open-numbers.js";
import type { TypeId, TypeRow } from "../types/rows/type-rows.js";
import { active } from "./active.js";
import type { Kept } from "./retention/kept.js";
import type { Question } from "./question.js";
import { positions, PredicateLiterals, write } from "./tidy.js";
import { Renumbering } from "./retention/renumber.js";
import { Occurrences } from "./occurrences.js";
import { Uses } from "./retention/uses.js";

export class CallSite implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly operation: OperationId;
    constructor(body: uint32, operation: OperationId) {
        this.body = body;
        this.operation = operation;
    }
}

// What a body calls, and where. The place is null for a function that is used as a value.
export class DeclaredUse implements ImplicitlyCopyable {
    readonly target: InstanceId | ExternalId;
    readonly origin: Origin | null;

    readonly observed: CallSite | null;
    constructor(target: InstanceId | ExternalId, origin: Origin | null, observed: CallSite | null) {
        this.observed = observed;
        this.target = target;
        this.origin = origin;
    }
}

export class RequirementUse implements ImplicitlyCopyable {
    readonly target: RequirementTarget;
    readonly origin: Origin | null;

    constructor(target: RequirementTarget, origin: Origin | null) {
        this.target = target;
        this.origin = origin;
    }
}

export class CopyUse implements ImplicitlyCopyable {
    readonly converting: boolean;
    readonly type: TypeId;
    readonly list: boolean;
    readonly origin: Origin;

    constructor(type: TypeId, list: boolean, converting: boolean, origin: Origin) {
        this.converting = converting;
        this.type = type;
        this.list = list;
        this.origin = origin;
    }
}

// What the bodies of a part name outside of themselves, each once. Only these ids need a translation, also in a group whose
// functions call each other.
export class References {
    types: IdList<TypeRow>;
    // The types that only a question of verify names. The type of the place has a layout with all of their members.
    asked: IdList<TypeRow>;
    calls: List<DeclaredUse>;
    copies: List<CopyUse>;
    deliveries: IdList<DeliveryKey>;
    evaluations: List<EvaluationTarget>;
    requirements: List<RequirementUse>;
    // In the order of the template.
    constants: IdList<Constant>;
    private seen: PairIndex;

    constructor() {
        this.types = new IdList<TypeRow>();
        this.asked = new IdList<TypeRow>();
        this.calls = createList<DeclaredUse>();
        this.copies = createList<CopyUse>();
        this.deliveries = new IdList<DeliveryKey>();
        this.evaluations = createList<EvaluationTarget>();
        this.requirements = createList<RequirementUse>();
        this.constants = new IdList<Constant>();
        this.seen = new PairIndex();
    }

    private type(this: mut<References>, id: TypeId): void {
        if (this.seen.insert(id.position, 0, 0) === null) {
            this.types.append(id);
        }
    }

    private operation(this: mut<References>, rows: BodyRows, id: OperationId, position: uint32): void {
        const row = rows.operations.at(id);
        const op = row.operation;
        if (is<Call>(op)) {
            const target = op.target;
            let observed: CallSite | null = null;
            if (rows.hasSupplies()) {
                for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
                    if (rows.binder(rows.pool.at(op.inputs, i)) !== null) {
                        observed = new CallSite(position, id);
                        break;
                    }
                }
            }
            if (is<Id<InstanceKey> | Id<ExternalKey>>(target)) {
                appendRow(this.calls, new DeclaredUse(target, row.origin, observed));
            } else if (is<MachineTarget>(target)) {
                this.type(target.type);
                const action = target.operation;
                if (is<ReplaceValue>(action) && action.view !== null) {
                    this.type(action.view);
                }
                const clone = cloneOf(target.operation);
                if (clone !== null) {
                    appendRow(this.calls, new DeclaredUse(clone, row.origin, null));
                }
                if (is<ListAction>(action) && is<Resize>(action.action) && clone === null) {
                    appendRow(this.copies, new CopyUse(target.type, true, false, row.origin));
                }
                if (is<Atomic>(action)) {
                    const atomic = action.action;
                    if (!is<Init>(atomic)) {
                        const order = successOrder(atomic);
                        if (is<Id<TypeRow>>(order)) {
                            this.type(order);
                        }
                    }
                    if (is<CompareExchange>(atomic) && is<Id<TypeRow>>(atomic.failure)) {
                        this.type(atomic.failure);
                    }
                }
            }
            const open = openTarget(target);
            if (is<CopyTarget>(open)) {
                this.type(open.type);
                appendRow(this.copies, new CopyUse(open.type, false, open.converting, row.origin));
            }
            if (is<RequirementTarget>(open)) {
                this.type(open.signature);
                appendRow(this.requirements, new RequirementUse(open, row.origin));
            }
            if (is<EvaluationTarget>(open)) {
                appendRow(this.evaluations, open);
            }
        } else if (is<Test>(op)) {
            for (let i: uint32 = 0; i < op.arms.count; i += 1) {
                this.asked.append(rows.pool.at(op.arms, i));
            }
            const predicate = op.predicate;
            if (predicate !== null) {
                this.asked.append(predicate);
            }
            this.asked.append(op.view);
        } else if (is<Borrow>(op)) {
            this.asked.append(op.view);
        } else if (is<Write>(op)) {
            if (op.view !== null) {
                this.type(op.view);
            }
        } else if (is<OpenCompute>(op)) {
            this.type(op.operation.type);
        } else if (is<Begin>(op)) {
            this.type(op.type);
        } else if (is<ArrayFill>(op)) {
            this.type(op.type);
        } else if (is<ArrayBuild>(op)) {
            this.type(op.type);
        } else if (is<Quoted>(op)) {
            this.type(op.type);
        } else if (is<Widen>(op)) {
            this.type(op.from);
            this.type(op.to);
        } else if (is<InterfaceBuild>(op)) {
            this.deliveries.append(op.delivery);
        }
    }

    private structure(this: mut<References>, body: Body): void {
        const tree = body.structure();
        for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
            const row = rowAt(tree.expressions, i);
            this.type(row.type);
            const op: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
            if (is<Projection<Child>>(op)) {
                const part: borrow<Field | SharedField | ArmValue | Element<Child> | ThroughLoan> = op.part;
                if (is<ArmValue>(part)) {
                    this.type(part.type);
                } else if (is<SharedField>(part)) {
                    this.type(part.type);
                    for (let j: uint32 = 0; j < rowCount(part.members); j += 1) {
                        this.type(rowAt(part.members, j).type);
                    }
                }
            } else if (is<TypeTest<Child>>(op)) {
                for (let j: uint32 = 0; j < rowCount(op.types); j += 1) {
                    this.asked.append(rowAt(op.types, j));
                }
            } else if (is<Cast<Child>>(op)) {
                if (op.delivery !== null) {
                    this.deliveries.append(op.delivery);
                }
            } else if (is<OpenScalar>(op)) {
                this.type(op.operation.type);
            } else if (is<FunctionValue<Child>>(op)) {
                const key = op.functionId;
                if (is<Id<InstanceKey> | Id<ExternalKey>>(key)) {
                    appendRow(this.calls, new DeclaredUse(key, row.site.origin, null));
                }
            }
        }
    }

    collect(this: mut<References>, body: Body, position: uint32): void {
        const rows: borrow<BodyRows> = body.rows;
        this.structure(body);
        // A body that never returns has no slot of its result type.
        const result = body.result;
        if (result !== null) {
            this.type(result.type);
        }
        for (let i: uint32 = 0; i < rows.slots.count(); i += 1) {
            this.type(rows.slots.at(new Id<Slot>(i)).type);
        }
        for (let i: uint32 = 0; i < rows.steps.count(); i += 1) {
            this.type(stepType(rows.steps.at(new Id<Step>(i))));
        }
        for (let i: uint32 = 0; i < rows.members.count(); i += 1) {
            this.type(rows.members.at(new Id<MemberField>(i)).member);
        }
        for (let i: uint32 = 0; i < rows.places.count(); i += 1) {
            this.type(rows.places.at(new Id<Place>(i)).type);
        }
        for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
            this.operation(rows, new Id<OperationRow>(i), position);
        }
    }

    private constant(this: mut<References>, id: Id<Constant>, row: Constant): void {
        this.constants.append(id);
        if (is<TypeKeyConstant>(row)) {
            this.type(row.type);
            this.type(row.subject);
        } else if (is<StaticConstant>(row)) {
            this.type(row.type);
            this.type(row.term);
        } else if (is<ScalarConstant>(row)) {
            this.type(row.type);
        } else if (is<OpenNumber>(row)) {
            this.type(row.type);
        } else if (is<AbsentConstant>(row)) {
            this.type(row.type);
        } else if (is<CallableConstant>(row)) {
            this.type(row.type);
            const target = row.target;
            if (is<Id<InstanceKey>>(target)) {
                appendRow(this.calls, new DeclaredUse(target, null, null));
            } else {
                appendRow(this.calls, new DeclaredUse(target, null, null));
            }
        } else if (!is<TextConstant>(row)) {
            throw new Error("Aggregate constant requires an evaluation result");
        }
    }

    // `marks` has a one for each constant of the range that a body names.
    named(
        this: mut<References>,
        constants: Arena<Constant>,
        run: Run<Constant, DirectRows>,
        marks: Uint32Vector,
    ): void {
        for (let i: uint32 = 0; i < run.count; i += 1) {
            if (marks.at(i) === 0) {
                continue;
            }
            const id = new Id<Constant>(run.first + i);
            this.constant(id, constants.at(id));
        }
    }
}

function choices(body: Body, kept: Kept): List<Branch> {
    let decisions = createList<Branch>();
    let destination: uint32 = 0;
    for (let i: uint32 = 0; i < body.rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        const answer = kept.chosen(id);
        if (answer !== null) {
            appendRow(decisions, new Branch(i, destination, answer, null, body.structure().link(id).point));
        }
        const tested = kept.answered(id);
        if (tested !== null) {
            const test = body.row(id).operation;
            if (!is<Test>(test)) {
                throw new Error("A recorded type answer must name its test");
            }
            appendRow(decisions, new Branch(i, destination, tested, test.view, body.structure().link(id).point));
        }
        destination += kept.width(id);
    }
    return move(decisions);
}

// The bodies of a function and of its arrows, and for each body how control can leave its operations.
export interface Codes {
    count(): uint32;
    body(position: uint32): borrow<Body, this>;
    ways(position: uint32): borrow<Ways, this>;
}

export class Code {
    readonly positions: TemplatePositions | null;
    readonly choices: List<Branch>;
    readonly body: Body;
    readonly ways: Ways;

    constructor(
        body: owned<Body>,
        ways: owned<Ways>,
        choices: owned<List<Branch>>,
        positions: owned<TemplatePositions | null>,
    ) {
        this.positions = move(positions);
        this.choices = move(choices);
        this.body = move(body);
        this.ways = move(ways);
    }
}

// The function and the arrows that it has.
export class Part implements Codes {
    private readonly codes: List<Code>;
    // The arrows by their numbers in the template. The first one belongs to the second body.
    readonly closures: IdList<ClosureKey>;
    readonly references: References;

    constructor(codes: owned<List<Code>>, closures: owned<IdList<ClosureKey>>, references: owned<References>) {
        this.codes = move(codes);
        this.closures = move(closures);
        this.references = move(references);
    }

    count(): uint32 {
        return rowCount(this.codes);
    }
    body(position: uint32): borrow<Body, this> {
        return this.code(position).body;
    }
    code(position: uint32): borrow<Code, this> {
        return rowAt(this.codes, position);
    }
    ways(position: uint32): borrow<Ways, this> {
        return this.code(position).ways;
    }
}

class Trimmed {
    readonly kept: Kept;
    readonly uses: Uses;

    constructor(kept: owned<Kept>, uses: owned<Uses>) {
        this.kept = move(kept);
        this.uses = move(uses);
    }
}

// What is left of each body, or null for an arrow that nothing builds any more.
export class Selection {
    private bodies: List<Trimmed | null>;
    private readonly closed: boolean;
    // Whether something is gone.
    changed: boolean;

    constructor(bodies: owned<List<Trimmed | null>>, changed: boolean, closed: boolean) {
        this.closed = closed;
        this.bodies = move(bodies);
        this.changed = changed;
    }

    // Takes what is left of the bodies. `range` has the constants of the template.
    part<C extends Codes>(
        codes: C,
        closures: IdList<ClosureKey>,
        constants: Arena<Constant>,
        range: Run<Constant, DirectRows>,
        stamps: mut<BodyStamps>,
    ): Part {
        let left = createList<Code>();
        let arrows = new IdList<ClosureKey>();
        let references = new References();
        let marks = zeros(range.count);
        let literals = new PredicateLiterals();
        for (let i: uint32 = 0; i < codes.count(); i += 1) {
            const row: borrow<Trimmed | null> = rowAt(this.bodies, i);
            if (row === null) {
                continue;
            }
            literals.require(row.uses, constants, range, marks);
            const input = codes.body(i);
            const numbers = new Renumbering(input.rows, row.uses, row.kept);
            const rows = new BodyRows(stamps.next());
            const ids = new Occurrences(input, rows, numbers);
            // The first trim defines the numbering. Only an application projects that numbering.
            let source = this.closed ? positions(input, row.uses, ids) : null;
            if (source !== null) {
                for (let j: uint32 = 0; j < rowCount(row.kept.tests); j += 1) {
                    appendRow(source.tests, rowAt(row.kept.tests, j));
                }
            }
            const body = write(input, row.uses, literals, move(rows), ids);
            references.collect(body, rowCount(left));
            let ways = new Ways();
            row.kept.project(codes.ways(i), ways);
            for (let j: uint32 = 0; j < row.uses.constants.count(); j += 1) {
                marks.replace(row.uses.constants.at(j).position - range.first, 1);
            }
            if (i !== 0) {
                arrows.append(closures.at(i - 1));
            }
            appendRow(left, new Code(move(body), move(ways), choices(codes.body(i), row.kept), move(source)));
        }
        references.named(constants, range, marks);
        return new Part(move(left), move(arrows), move(references));
    }
}

// Null if the work is refused.
export function select<Q extends Question, C extends Codes>(
    question: mut<Q>,
    codes: C,
    closures: IdList<ClosureKey>,
    constants: Arena<Constant>,
    reports: mut<Reports>,
): Selection | null {
    let bodies = createList<Trimmed | null>();
    let places = new PairIndex();
    for (let i: uint32 = 0; i < codes.count(); i += 1) {
        appendRow<Trimmed | null>(bodies, null);
    }
    for (let i: uint32 = 0; i < closures.count(); i += 1) {
        places.insert(closures.at(i).position, 0, i + 1);
    }
    let reached = new Uint32Vector(0xffff_ffff);
    let seen = zeros(codes.count());
    let changed = false;
    reached.append(0);
    for (let next: uint32 = 0; next < reached.count(); next += 1) {
        const position = reached.at(next);
        const body = codes.body(position);
        let kept = active(question, body, codes.ways(position), constants, reports);
        if (kept === null) {
            return null;
        }
        if (kept.count !== body.rows.operations.count() || kept.hasMatches() || rowCount(kept.tests) !== 0) {
            changed = true;
        }
        const uses = new Uses(body, kept);
        // A retained decision uses its literal, so the old operand is not a storage demand.
        if (uses.retained().needsLiteral(true) || uses.retained().needsLiteral(false)) {
            const tree = body.structure();
            for (let i: uint32 = 0; i < body.rows.operations.count(); i += 1) {
                const id = new Id<OperationRow>(i);
                if (kept.chosen(id) !== null && uses.retained().choice(tree.link(id).point) === null) {
                    kept.retainChoice(id);
                }
            }
        }
        for (let i: uint32 = 0; i < uses.closures.count(); i += 1) {
            const arrow = places.lookup(uses.closures.at(i).position, 0);
            if (arrow === null) {
                throw new Error("Arrow outside of its function");
            }
            if (seen.at(arrow) !== 0) {
                continue;
            }
            seen.replace(arrow, 1);
            reached.append(arrow);
        }
        exchangeRow<Trimmed | null>(bodies, position, new Trimmed(move(kept), move(uses)));
    }
    return new Selection(move(bodies), changed || reached.count() !== codes.count(), question.closed());
}
