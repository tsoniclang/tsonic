import type { OperationRow } from "../../src/core/operations/operation.js";
import { Arena } from "../../src/base/identity/arena.js";
import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import {
    AppendRange,
    Construct,
    FieldGroup,
    Initializer,
    Projection,
    Wait,
    Fill,
    Compare,
    ShortCircuit as Either,
    TypeTest,
} from "../../src/core/bodies/expressions.js";
import { OpenQuotation, type Child, type Pause } from "../../src/core/bodies/links.js";
import {
    PatternCheck,
    Protected,
    Branch as If,
    Choose as Match,
    Declare,
    Elements,
    ReturnValue,
    Sequence,
    Store as StoreValue,
    Traversal,
    Update as Add,
} from "../../src/core/bodies/statements.js";
import {
    BodyStamps,
    Deliver,
    Enter,
    Complete,
    ExpressionRef,
    StatementRef,
    Observe,
    type Point,
    Request,
} from "../../src/core/bodies/structure.js";
import type { CopyTarget, EvaluationTarget, Target } from "../../src/core/operations/call.js";
import { Bound } from "../../src/core/operations/compute.js";
import { Await, Choose, Leave as Exit, Protect as Guard } from "../../src/core/operations/control.js";
import { type Constant, type ConstantId, ScalarConstant } from "../../src/core/storage/constant.js";
import type { DeliveryId, ExternalId, InstanceId, ModuleConstantId } from "../../src/core/storage/key.js";
import { Counter } from "../../src/diagnostics/counter.js";
import { budgetWork } from "../../src/diagnostics/dimensions.js";
import { Reports } from "../../src/diagnostics/reports.js";
import type { Targets } from "../../src/lowering/frame/frame.js";
import { LoweringInputs, arrowsOf, lower } from "../../src/lowering/statements/lower.js";
import { domainInt32 } from "../../src/names/declarations/standard.js";
import { NumericBits } from "../../src/platform/bits.js";
import { Error, is, move, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../src/platform/list.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../src/source/limits.js";
import { ModuleKey } from "../../src/source/project.js";
import { Span } from "../../src/source/span.js";
import { QuoteSlot } from "../../src/types/formation/quotations.js";
import type { Node, NodeId } from "../../src/syntax/nodes/node.js";
import { opAdd } from "../../src/syntax/tokens/operators.js";
import {
    type Kind,
    kindAbsence,
    kindBoolean,
    kindList,
    kindInt32,
    kindString,
    kindUnion,
} from "../../src/types/domains/domains.js";
import {
    compareText,
    modeWrapping,
    NumericOperation,
    relationEqual,
    relationGreater,
} from "../../src/types/domains/operators.js";
import { Scalar } from "../../src/types/domains/value.js";
import {
    type Input,
    ownedPassing,
    Partition,
    type PassingMode,
    readPassing,
    type TypeId,
    type TypeRow,
    type Quotes,
} from "../../src/types/rows/type-rows.js";
import { BodyEnd, BodyResult, TypedBody, TypedRows } from "../../src/typing/rows/body.js";
import {
    ArrayValue,
    Awaiting,
    ListSource,
    RecordPart,
    RecordSource,
    type TypedExpression,
    QuotedRead,
    Comparison,
    Question,
    Read,
    ShortCircuit,
    Tested,
} from "../../src/typing/rows/expressions.js";
import { SourceField } from "../../src/typing/rows/field-rows.js";
import { Local } from "../../src/typing/rows/locals.js";
import {
    Branch,
    CaseArm,
    CaseKey,
    Evaluation,
    Settling,
    Handler,
    Protect,
    Expecting,
    SwitchChoice,
    Declaration,
    Iteration,
    Return,
    Store,
    type TypedStatement,
    Update,
} from "../../src/typing/rows/statements.js";
import type { Selected } from "../../src/typing/rows/targets.js";

const integer = new Id<TypeRow>(0);
const list = new Id<TypeRow>(1);
const logical = new Id<TypeRow>(2);
const text = new Id<TypeRow>(3);
const absent = new Id<TypeRow>(4);
const optional = new Id<TypeRow>(5);
class Types implements Targets {
    required(node: NodeId, made: boolean): Constant | ConstantId | ModuleConstantId | EvaluationTarget {
        throw new Error("Unexpected required");
    }
    copy(type: TypeId): InstanceId | CopyTarget | null {
        throw new Error("Unexpected copy");
    }
    resize(list: TypeId): InstanceId | null {
        throw new Error("Unexpected resize");
    }
    call(target: Selected, quotes: Quotes | null): Target {
        throw new Error("Unexpected call");
    }
    target(target: Selected): InstanceId | ExternalId {
        throw new Error("Unexpected target");
    }
    resultAccess(target: Selected): PassingMode {
        throw new Error("Unexpected resultAccess");
    }
    parameter(target: Selected, position: uint32): TypeId | null {
        throw new Error("Unexpected parameter");
    }
    alternativeCount(type: TypeId): uint32 {
        return 2;
    }
    alternative(type: TypeId, position: uint32): TypeId {
        return position === 0 ? text : absent;
    }
    job(target: Selected, position: uint32): InstanceId | null {
        throw new Error("Unexpected job");
    }
    access(target: Selected, position: uint32): PassingMode {
        throw new Error("Unexpected access");
    }
    primitive(kind: Kind): TypeId {
        return kind.same(kindBoolean) ? logical : absent;
    }
    convertsContract(from: TypeId, to: TypeId): boolean {
        return false;
    }
    callableOnce(type: TypeId): boolean {
        throw new Error("Unexpected callableOnce");
    }
    input(type: TypeId, position: uint32): Input {
        throw new Error("Unexpected input");
    }
    output(type: TypeId): PassingMode {
        throw new Error("Unexpected output");
    }
    size(extent: TypeId): uint32 {
        throw new Error("Unexpected size");
    }
    kind(type: TypeId): Kind {
        if (type.same(list)) {
            return kindList;
        }
        if (type.same(logical)) {
            return kindBoolean;
        }
        if (type.same(optional)) {
            return kindUnion;
        }
        if (type.same(text)) {
            return kindString;
        }
        if (type.same(absent)) {
            return kindAbsence;
        }
        return kindInt32;
    }
    open(type: TypeId): boolean {
        return false;
    }
    delivery(from: TypeId, seen: TypeId): DeliveryId {
        throw new Error("Unexpected delivery");
    }
    receiver(node: NodeId): NodeId | null {
        return null;
    }
    span(node: NodeId): Span {
        return new Span(new ModuleKey("app", "test", 0), node.position, node.position + 1);
    }
}

// The two comparison examples enter here as checked rows. Reuse expression ids
// deliberately to check that each evaluation gets a different occurrence.
function sample(names: boolean): TypedBody {
    let rows = new TypedRows();
    const site = new Id<Node>(0);
    const array = rows.locals.input(new Local(site, "xs", list, readPassing, false));
    const output = names ? optional : integer;
    const element = names ? text : integer;
    const result = rows.locals.declare(new Id<Node>(1), new Local(site, "result", output, ownedPassing, true));
    const item = rows.locals.declare(new Id<Node>(2), new Local(site, "x", element, readPassing, false));
    const source = rows.expression(site, list, new Read(array));
    const zero = rows.expression(site, integer, Scalar.number(domainInt32, new NumericBits(0, 0, 0, 0)));
    const initial = names ? rows.expression(site, absent, Scalar.absent()) : zero;
    const current = rows.expression(site, output, new Read(result));
    const value = rows.expression(site, element, new Read(item));
    let children = new IdList<TypedStatement>();
    children.append(rows.statement(site, new Declaration(result, initial, null)));
    const test = names ? rows.expression(site, text, "bcd") : zero;
    const comparison = names
        ? new Comparison(relationEqual, compareText, value, test)
        : new Comparison(relationGreater, domainInt32, value, test);
    let predicate = rows.expression(site, logical, comparison);
    if (names) {
        const empty = rows.expression(
            site,
            logical,
            new Tested(current, new Partition(absent, text), null, new Question(absent, false, null)),
        );
        predicate = rows.expression(site, logical, new ShortCircuit(true, empty, predicate));
    }
    const operation = new NumericOperation(opAdd, domainInt32, modeWrapping);
    const change = names
        ? rows.statement(site, new Store(current, value, null))
        : rows.statement(site, new Update(current, operation, value, false));
    const branch = rows.statement(site, new Branch(predicate, change, null));
    children.append(rows.statement(site, new Iteration(source, item, list, branch, false)));
    children.append(rows.statement(site, new Return(current)));
    const sequence = rows.sequence(children);
    const root = rows.statement(site, sequence);
    return new TypedBody(
        move(rows),
        root,
        new BodyResult(output, ownedPassing, false),
        null,
        new BodyEnd(false, null, null),
    );
}

export function example(names: boolean): boolean {
    const limits = new ProjectLimits(
        new SourceLimits(1, 1000, 1000, 10),
        new AnalysisLimits(128, 100000, 100),
        new EvaluationLimits(1000, 100, 1000),
    );
    let reports = new Reports(limits, new Counter(budgetWork, 100000));
    let constants = new Arena<Constant>();
    let stamps = new BodyStamps();
    const typed = sample(names);
    const closures = arrowsOf(typed.rows, 0);
    const targets = new Types();
    const group = lower(stamps, typed, new LoweringInputs(closures, targets), constants, reports);
    if (group === null || rowCount(group) !== 1) {
        return false;
    }
    const body = rowAt(group, 0);
    const tree = body.structure();
    if (rowCount(tree.links) !== body.rows.operations.count()) {
        return false;
    }
    const root = rowAt(tree.statements, tree.root.position);
    if (!is<Sequence>(root.kind) || rowCount(root.kind.children) !== 3) {
        return false;
    }
    const start = rowAt(tree.statements, rowAt(root.kind.children, 0).position);
    const loop = rowAt(tree.statements, rowAt(root.kind.children, 1).position);
    const result = rowAt(tree.statements, rowAt(root.kind.children, 2).position);
    if (
        !is<Declare<Child>>(start.kind) ||
        !is<ReturnValue<Child>>(result.kind) ||
        !is<Traversal<Child, Pause, Point>>(loop.kind)
    ) {
        return false;
    }
    if (
        !is<Elements>(loop.kind.protocol) ||
        loop.kind.protocol.index !== null ||
        !is<Request>(rowAt(loop.site.phases, loop.kind.request.phase)) ||
        !is<Deliver>(rowAt(loop.site.phases, loop.kind.deliver.phase))
    ) {
        return false;
    }
    const branch = rowAt(tree.statements, loop.kind.body.position);
    if (!is<If<Child>>(branch.kind) || branch.kind.no !== null || branch.kind.test.decision === null) {
        return false;
    }
    const change = rowAt(tree.statements, branch.kind.yes.position);
    const predicate = rowAt(tree.expressions, branch.kind.test.expression.position);
    let tests: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(tree.links); i += 1) {
        const op = body.rows.operations.at(new Id<OperationRow>(i));
        if (is<Choose>(op.operation)) {
            const node = rowAt(tree.links, i).point.node;
            if (!is<ExpressionRef>(node)) {
                return false;
            }
            tests += 1;
        }
    }
    if (names) {
        if (!is<Either<Child>>(predicate.kind) || !is<StoreValue<Child>>(change.kind)) {
            return false;
        }
        const left = rowAt(tree.expressions, predicate.kind.left.expression.position);
        const right = rowAt(tree.expressions, predicate.kind.right.expression.position);
        return (
            tests === 2 && predicate.kind.decisive && is<TypeTest<Child>>(left.kind) && is<Compare<Child>>(right.kind)
        );
    }
    return (
        tests === 1 &&
        is<Compare<Child>>(predicate.kind) &&
        is<Add<Child>>(change.kind) &&
        change.kind.old.phase < change.kind.compute.phase &&
        change.kind.compute.phase < change.kind.install.phase
    );
}

// The two labels and the default enter the same body. Both key tests
// consume the held input. The second check runs only after the first miss.
function keyed(written: boolean): TypedBody {
    let rows = new TypedRows();
    const site = new Id<Node>(0);
    const input = rows.locals.input(new Local(site, "value", integer, readPassing, false));
    const subject = rows.expression(site, integer, new Read(input));
    let keys = createList<CaseKey>();
    for (let i: uint32 = 0; i < 2; i += 1) {
        const left = rows.expression(site, integer, new Read(input));
        const right = rows.expression(site, integer, Scalar.number(domainInt32, new NumericBits(0, 0, 0, i)));
        const test = rows.expression(site, logical, new Comparison(relationEqual, domainInt32, left, right));
        appendRow(keys, new CaseKey(left, test));
    }
    const result = rows.expression(site, logical, Scalar.logical(!written));
    const returned = rows.statement(site, new Return(result));
    let cases = createList<CaseArm>();
    appendRow(cases, new CaseArm(site, move(keys), true, returned));
    const arms = rows.switches.add(move(cases));
    let children = new IdList<TypedStatement>();
    const array = rows.expression(site, list, new ArrayValue(integer, 0, 0, true));
    const quotation = rows.expression(site, text, new QuotedRead(new QuoteSlot(3), site));
    children.append(rows.statement(site, new Evaluation(array)));
    children.append(rows.statement(site, new Evaluation(quotation)));
    children.append(rows.statement(site, new SwitchChoice(subject, arms)));
    const group = rows.sequence(children);
    const root = rows.statement(site, group);
    return new TypedBody(
        move(rows),
        root,
        new BodyResult(logical, ownedPassing, false),
        null,
        new BodyEnd(false, null, null),
    );
}

export function grouped(written: boolean): boolean {
    const limits = new ProjectLimits(
        new SourceLimits(1, 1000, 1000, 10),
        new AnalysisLimits(128, 100000, 100),
        new EvaluationLimits(1000, 100, 1000),
    );
    let reports = new Reports(limits, new Counter(budgetWork, 100000));
    let constants = new Arena<Constant>();
    constants.add(new ScalarConstant(logical, Scalar.logical(false)));
    let stamps = new BodyStamps();
    const typed = keyed(written);
    const closures = arrowsOf(typed.rows, 0);
    const targets = new Types();
    const group = lower(stamps, typed, new LoweringInputs(closures, targets), constants, reports);
    if (group === null || rowCount(group) !== 1) {
        return false;
    }
    let found: uint32 = 0;
    for (let i: uint32 = 1; i < constants.count(); i += 1) {
        const value = constants.at(new Id<Constant>(i));
        const flag = is<ScalarConstant>(value) ? value.value.booleanValue() : null;
        if (flag !== null && !flag) {
            found += 1;
        }
    }
    const body = rowAt(group, 0);
    const tree = body.structure();
    const root = rowAt(tree.statements, tree.root.position);
    if (found !== 1 || !is<Sequence>(root.kind) || rowCount(root.kind.children) !== 3) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const expression = rowAt(tree.expressions, i);
        let observed = false;
        for (let j: uint32 = 0; j < rowCount(expression.site.phases); j += 1) {
            if (is<Observe>(rowAt(expression.site.phases, j))) {
                observed = true;
            }
        }
        if (!observed) {
            return false;
        }
    }
    const fill = rowAt(tree.expressions, 0);
    const quote = rowAt(tree.expressions, 1);
    if (
        !is<Fill>(fill.kind) ||
        !is<OpenQuotation>(quote.kind) ||
        !is<QuoteSlot>(quote.kind.quotation) ||
        quote.kind.quotation.position !== 3
    ) {
        return false;
    }
    const choice = rowAt(tree.statements, rowAt(root.kind.children, 2).position);
    if (!is<Match<Child>>(choice.kind) || rowCount(choice.kind.arms) !== 1 || choice.kind.miss === null) {
        return false;
    }
    const arm = rowAt(choice.kind.arms, 0);
    if (rowCount(arm.keys) !== 2 || arm.body.position !== choice.kind.miss.position) {
        return false;
    }
    let decisions: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(tree.links); i += 1) {
        const op = body.rows.operations.at(new Id<OperationRow>(i));
        if (is<Choose>(op.operation)) {
            const node = rowAt(tree.links, i).point.node;
            const input = rowAt(arm.keys, 1 - decisions);
            if (!is<ExpressionRef>(node) || input.decision === null || node.position !== input.expression.position) {
                return false;
            }
            decisions += 1;
        }
    }
    return decisions === 2 && rowCount(tree.links) === body.rows.operations.count();
}

function producerRows(): TypedBody {
    const node = new Id<Node>(0);
    let rows = new TypedRows();
    const input = rows.locals.input(new Local(node, "items", list, ownedPassing, false));
    const record = rows.locals.input(new Local(node, "source", text, readPassing, false));
    const condition = rows.locals.input(new Local(node, "flag", logical, ownedPassing, true));
    const count = rows.locals.input(new Local(node, "length", integer, readPassing, false));
    const task = rows.locals.input(new Local(node, "task", optional, ownedPassing, false));
    const flag = rows.expression(node, logical, new Read(condition));
    const yes = rows.expression(node, logical, Scalar.logical(true));
    const zero = rows.expression(node, integer, Scalar.number(domainInt32, new NumericBits(0, 0, 0, 0)));
    const xs = rows.expression(node, list, new Read(input));
    const spread = rows.expression(node, list, new ListSource(xs));
    let items = new IdList<TypedExpression>();
    items.append(zero);
    items.append(spread);
    items.append(zero);
    const made = rows.list(integer, items);
    const collection = rows.expression(node, list, made);
    const source = rows.expression(node, text, new Read(record));
    let fields = createList<SourceField>();
    appendRow(fields, new SourceField(integer, 1, integer));
    appendRow(fields, new SourceField(integer, null, integer));
    const first = rows.sourceFields(fields);
    const group = rows.expression(node, text, new RecordSource(source, true, first, 2, false));
    const empty = rows.expression(node, text, new RecordSource(source, true, first + 1, 1, false));
    let entries = createList<RecordPart>();
    appendRow(entries, new RecordPart(group, null, text, ownedPassing));
    appendRow(entries, new RecordPart(empty, null, text, ownedPassing));
    appendRow(entries, new RecordPart(zero, 0, integer, ownedPassing));
    const literal = rows.record(entries);
    const madeRecord = rows.expression(node, text, literal);
    const handle = rows.expression(node, optional, new Read(task));
    const result = rows.expression(node, integer, new Awaiting(handle));
    let children = new IdList<TypedStatement>();
    children.append(rows.statement(node, new Evaluation(collection)));
    children.append(rows.statement(node, new Evaluation(madeRecord)));
    children.append(rows.statement(node, new Settling(flag, false, new Store(flag, yes, null))));
    children.append(rows.statement(node, new Expecting(count, 2, node)));
    const emptySequence = rows.sequence(new IdList<TypedStatement>());
    const block = rows.statement(node, emptySequence);
    children.append(rows.statement(node, new Protect(block, new Handler(null, block), null, text)));
    children.append(rows.statement(node, new Protect(block, null, block, text)));
    children.append(rows.statement(node, new Return(result)));
    const sequence = rows.sequence(children);
    const root = rows.statement(node, sequence);
    return new TypedBody(
        move(rows),
        root,
        new BodyResult(integer, ownedPassing, false),
        null,
        new BodyEnd(false, null, null),
    );
}

export function producers(): boolean {
    const limits = new ProjectLimits(
        new SourceLimits(1, 1000, 1000, 10),
        new AnalysisLimits(128, 100000, 100),
        new EvaluationLimits(1000, 100, 1000),
    );
    let reports = new Reports(limits, new Counter(budgetWork, 100000));
    let constants = new Arena<Constant>();
    let stamps = new BodyStamps();
    const typed = producerRows();
    const closures = arrowsOf(typed.rows, 0);
    const targets = new Types();
    const group = lower(stamps, typed, new LoweringInputs(closures, targets), constants, reports);
    if (group === null || rowCount(group) !== 1) {
        return false;
    }
    const body = rowAt(group, 0);
    const tree = body.structure();
    let listParts = false;
    let recordParts = false;
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const row = rowAt(tree.expressions, i);
        if (!is<Construct<Child>>(row.kind)) {
            continue;
        }
        if (rowCount(row.kind.parts) !== 3) {
            return false;
        }
        const first = rowAt(row.kind.parts, 0);
        const second = rowAt(row.kind.parts, 1);
        const last = rowAt(row.kind.parts, 2);
        if (!is<Initializer<Child>>(last)) {
            return false;
        }
        if (is<AppendRange<Child>>(second) && is<Initializer<Child>>(first)) {
            listParts =
                second.whole &&
                second.remaining === 1 &&
                first.install.phase < second.install.phase &&
                second.install.phase < last.install.phase &&
                last.position === 2;
        } else if (is<FieldGroup<Child>>(first) && is<FieldGroup<Child>>(second)) {
            if (rowCount(first.fields) !== 1 || rowCount(second.fields) !== 0) {
                return false;
            }
            const field = rowAt(first.fields, 0);
            const projected = rowAt(tree.expressions, field.value.expression.position);
            recordParts =
                field.position === 1 &&
                last.position === 0 &&
                is<Projection<Child>>(projected.kind) &&
                field.install.phase === field.value.take.phase &&
                field.install.phase === row.kind.complete.phase &&
                last.install.phase === row.kind.complete.phase &&
                last.value.take.phase === row.kind.complete.phase;
        }
    }
    let linked: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(tree.links); i += 1) {
        const op = body.rows.operations.at(new Id<OperationRow>(i)).operation;
        const point = rowAt(tree.links, i).point;
        const node = point.node;
        if (is<StatementRef>(node)) {
            const row = rowAt(tree.statements, node.position);
            if (is<Choose>(op) && is<StoreValue<Child>>(row.kind)) {
                const condition = row.kind.condition;
                if (
                    condition === null ||
                    condition.presence ||
                    condition.when ||
                    condition.decision.phase !== point.phase ||
                    condition.old.phase >= point.phase ||
                    row.kind.replace.phase <= point.phase
                ) {
                    return false;
                }
                linked += 1;
            } else if (
                is<Bound>(op) &&
                is<PatternCheck<Child>>(row.kind) &&
                row.kind.check.phase === point.phase &&
                row.kind.index === 2
            ) {
                linked += 2;
            } else if (is<Guard>(op) && is<Protected>(row.kind)) {
                if (
                    point.phase !== 0 ||
                    !is<Enter>(rowAt(row.site.phases, point.phase)) ||
                    !is<Complete>(rowAt(row.site.phases, row.kind.after.phase))
                ) {
                    return false;
                }
                if (row.kind.finalizer === null) {
                    linked += 16;
                } else {
                    linked += 32;
                }
            } else if (is<Exit>(op) && is<ReturnValue<Child>>(row.kind)) {
                const value = row.kind.value;
                if (value !== null && value.take.phase === point.phase) {
                    linked += 4;
                }
            }
        } else if (is<Await>(op)) {
            const row = rowAt(tree.expressions, node.position);
            if (is<Wait<Child, Pause>>(row.kind) && row.kind.waiting.suspend.phase === point.phase) {
                linked += 8;
            }
        }
    }
    return listParts && recordParts && linked === 63;
}
