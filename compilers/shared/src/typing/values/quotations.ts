import { Id } from "../../base/identity/id.js";
import { WrappingOperator } from "../../names/declarations/core.js";
import { IdList } from "../../base/identity/list.js";
import { issueAST04 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { NumericDomain } from "../../names/declarations/standard.js";
import {
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../../platform/list.js";
import { Field } from "../../syntax/nodes/declaration.js";
import { Binary, Call } from "../../syntax/nodes/expression.js";
import { falseLiteral, Literal, nullLiteral, trueLiteral } from "../../syntax/tokens/leaves.js";
import { TextLiteral } from "../../syntax/nodes/production.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { binaryCoalesce, binaryStrictEqual, binaryStrictNotEqual } from "../../syntax/tokens/operation-roles.js";
import {
    type NumericOperator,
    opAdd,
    opDivide,
    opMultiply,
    opNegate,
    opRemainder,
    opSubtract,
} from "../../syntax/tokens/operators.js";
import { kindAbsence } from "../../types/domains/domains.js";
import { OpenNumber, type OpenOperation } from "../../types/builtins/open-numbers.js";
import {
    compareTruth,
    compareText,
    Relation,
    relationEqual,
    relationGreater,
    relationGreaterEqual,
    relationLess,
    relationLessEqual,
} from "../../types/domains/operators.js";
import {
    Named,
    type QuotationId,
    type Quotations,
    ReadField,
    ReadInput,
    type Term,
    Written,
} from "../../types/formation/quotations.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedBody, TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import {
    Calculation,
    Choice,
    Comparison,
    Conversion,
    type ExpressionId,
    Joining,
    ModuleRead,
    Negation,
    OpenCalculation,
    Projection,
    QuotedRead,
    Read,
    ShortCircuit,
    StaticRead,
    Tested,
    Transfer,
    type TypedExpression,
    UnaryCalculation,
    View,
} from "../rows/expressions.js";
import { writtenNumber } from "./literals.js";
import { Return, Sequence, type TypedStatement } from "../rows/statements.js";

export const outsideName =
    "The code of an arrow for an ast parameter knows only the parameters of the arrow. Pass the value as an input of the function.";
const otherForm = "An AST does not have this form. The handbook lists the operations that it has.";
const privateField = "An AST does not show a private field.";
const noValue = "The arrow has to give a value.";

// An arrow whose body fits its type.
export class CheckedArrow {
    readonly type: TypeId;
    readonly body: TypedBody;

    constructor(type: TypeId, body: owned<TypedBody>) {
        this.type = type;
        this.body = move(body);
    }
}

// The next expression, with the type that a test has left at its use.
class Visit implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly type: TypeId;

    constructor(id: ExpressionId, type: TypeId) {
        this.id = id;
        this.type = type;
    }
}

// The terms of the inputs are written.
class Finish implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: TypeId;
    // A field has one input, and its name is that of the field.
    readonly field: boolean;
    readonly pair: boolean;

    constructor(name: owned<string>, type: TypeId, field: boolean, pair: boolean) {
        this.name = name;
        this.type = type;
        this.field = field;
        this.pair = pair;
    }
}

// `null` in a comparison. The test of the checker does not keep it as an operand.
class Nothing implements ImplicitlyCopyable {
    constructor() {}
}

type Task = Visit | Finish | Nothing;

function relationName(relation: Relation): string {
    if (relation.same(relationEqual)) {
        return "equal";
    }
    if (relation.same(relationLess)) {
        return "less";
    }
    if (relation.same(relationLessEqual)) {
        return "lessOrEqual";
    }
    if (relation.same(relationGreater)) {
        return "greater";
    }
    return relation.same(relationGreaterEqual) ? "greaterOrEqual" : "different";
}

// Null for an operator that no AST has.
function operatorName(operator: NumericOperator): string | null {
    if (operator.same(opAdd)) {
        return "add";
    }
    if (operator.same(opSubtract)) {
        return "subtract";
    }
    if (operator.same(opMultiply)) {
        return "multiply";
    }
    if (operator.same(opDivide)) {
        return "divide";
    }
    if (operator.same(opRemainder)) {
        return "remainder";
    }
    return operator.same(opNegate) ? "negate" : null;
}

function openName(operation: OpenOperation): string | null {
    const form = operation.form;
    if (is<Relation>(form)) {
        return relationName(form);
    }
    if (is<WrappingOperator>(form)) {
        return null;
    }
    return is<Id<TypeRow>>(form) ? "convert" : operatorName(form);
}

function comparisonName(form: Comparison): string | null {
    const subject = form.subject;
    const basic = is<NumericDomain>(subject) || subject.same(compareTruth) || subject.same(compareText);
    return basic ? relationName(form.relation) : null;
}

// Whether the source writes the value here. A name or a member that is known has the same meaning in the rows.
function literal(context: Context, node: NodeId): boolean {
    const syntax = context.bindings.syntax();
    const data = syntax.production(node);
    if (is<TextLiteral>(data) || writtenNumber(syntax, node) !== null) {
        return true;
    }
    if (is<Literal>(data)) {
        return data.same(trueLiteral) || data.same(falseLiteral) || data.same(nullLiteral);
    }
    return false;
}

// Follows the rows of one body. A step gives null, or why no AST has the expression.
class Walk {
    private readonly rows: borrow<TypedRows, rows>;
    private tasks: List<Task>;
    private terms: IdList<Term>;

    constructor(rows: TypedRows) {
        this.rows = rows;
        this.tasks = createList<Task>();
        this.terms = new IdList<Term>();
    }

    private visit(this: mut<Walk>, id: ExpressionId): void {
        appendRow<Task>(this.tasks, new Visit(id, this.rows.expressions.at(id).type));
    }

    // The first input is on top, so its terms are written first.
    private operation(
        this: mut<Walk>,
        name: string | null,
        type: TypeId,
        first: ExpressionId,
        second: ExpressionId | null,
    ): string | null {
        if (name === null) {
            return otherForm;
        }
        appendRow<Task>(this.tasks, new Finish(name, type, false, second !== null));
        if (second !== null) {
            this.visit(second);
        }
        this.visit(first);
        return null;
    }

    // The inputs are two arguments beside each other.
    private pair(this: mut<Walk>, name: string, type: TypeId, first: uint32): string | null {
        const left = this.rows.argument(first, 0);
        const right = this.rows.argument(first, 1);
        return this.operation(name, type, left, right);
    }

    private field(this: mut<Walk>, context: Context, form: Projection, type: TypeId): string | null {
        const field = form.field;
        const data = field === null ? null : context.bindings.syntax().production(context.bindings.definition(field));
        if (form.shared !== null) {
            return otherForm;
        }
        if (is<Field>(data) && data.restricted) {
            return privateField;
        }
        appendRow<Task>(this.tasks, new Finish(this.rows.places.nameOf(form.name), type, true, false));
        this.visit(form.base);
        return null;
    }

    // `x === null` and `x !== null`, with the operands in the order of the source.
    private absence(this: mut<Walk>, context: Context, form: Tested, row: TypedExpression): string | null {
        const syntax = context.bindings.syntax();
        const data = syntax.production(row.node);
        if (
            !is<Binary>(data) ||
            (!data.operator.same(binaryStrictEqual) && !data.operator.same(binaryStrictNotEqual))
        ) {
            return otherForm;
        }
        appendRow<Task>(
            this.tasks,
            new Finish(data.operator.same(binaryStrictEqual) ? "equal" : "different", row.type, false, true),
        );
        const subject = this.rows.expressions.at(form.subject).node;
        const last = subject.position >= data.right.of(row.node).position;
        if (last) {
            this.visit(form.subject);
        }
        appendRow<Task>(this.tasks, new Nothing());
        if (!last) {
            this.visit(form.subject);
        }
        return null;
    }

    private inverted(this: mut<Walk>, context: Context, form: Negation, row: TypedExpression): string | null {
        const operand = this.rows.expressions.at(form.operand);
        const test = operand.meaning;
        // `!==` with null is one operation of the source.
        if (is<Tested>(test) && operand.node.same(row.node)) {
            return this.absence(context, test, row);
        }
        return this.operation("not", row.type, form.operand, null);
    }

    private choice(this: mut<Walk>, context: Context, form: Choice, row: TypedExpression): string | null {
        const data = context.bindings.syntax().production(row.node);
        const test = this.rows.expressions.at(form.test).meaning;
        if (!is<Binary>(data) || !data.operator.same(binaryCoalesce) || !is<Tested>(test)) {
            return otherForm;
        }
        return this.operation("coalesce", row.type, test.subject, form.no);
    }

    private open(this: mut<Walk>, context: Context, task: Visit, output: mut<Quotations>): string | null {
        const row: TypedExpression = this.rows.expressions.at(task.id);
        const form = row.meaning;
        if (is<Scalar | OpenNumber | string>(form)) {
            if (!literal(context, row.node)) {
                return otherForm;
            }
            this.terms.append(output.write(new Written(form, task.type)));
            return null;
        }
        if (is<Read>(form)) {
            if (!this.rows.locals.isParameter(form.local)) {
                return otherForm;
            }
            this.terms.append(output.write(new ReadInput(form.local.position, task.type)));
            return null;
        }
        if (is<View>(form)) {
            appendRow<Task>(this.tasks, new Visit(form.base, task.type));
            return null;
        }
        if (is<Transfer>(form)) {
            // The value of a place, and not `value.clone()` or `move(…)`.
            if (form.moving || !this.rows.expressions.at(form.operand).node.same(row.node)) {
                return otherForm;
            }
            appendRow<Task>(this.tasks, new Visit(form.operand, task.type));
            return null;
        }
        if (is<Projection>(form)) {
            return this.field(context, form, task.type);
        }
        if (is<Tested>(form)) {
            return this.absence(context, form, row);
        }
        if (is<Negation>(form)) {
            return this.inverted(context, form, row);
        }
        if (is<Choice>(form)) {
            return this.choice(context, form, row);
        }
        if (is<ShortCircuit>(form)) {
            return this.operation(form.decisive ? "or" : "and", row.type, form.left, form.right);
        }
        if (is<Comparison>(form)) {
            return this.operation(comparisonName(form), row.type, form.left, form.right);
        }
        if (is<Calculation | UnaryCalculation>(form) && is<Call>(context.bindings.syntax().production(row.node))) {
            return otherForm;
        }
        if (is<Calculation>(form)) {
            return this.operation(operatorName(form.operation.operator), row.type, form.left, form.right);
        }
        if (is<UnaryCalculation>(form)) {
            return this.operation(operatorName(form.operation.operator), row.type, form.operand, null);
        }
        if (is<OpenCalculation>(form)) {
            return this.operation(openName(form.operation), row.type, form.left, form.right);
        }
        const data = context.bindings.syntax().production(row.node);
        if (is<Conversion>(form)) {
            const plain = is<Call>(data);
            return this.operation(plain ? "convert" : null, row.type, form.operand, null);
        }
        if (is<Joining>(form)) {
            if (!is<Binary>(data) || form.count !== 2) {
                return otherForm;
            }
            return this.pair("join", row.type, form.first);
        }
        return is<ModuleRead | StaticRead | QuotedRead>(form) ? outsideName : otherForm;
    }

    private finish(this: mut<Walk>, task: Finish, output: mut<Quotations>): void {
        const second = task.pair ? this.terms.pop() : null;
        const first = this.terms.pop();
        this.terms.append(
            output.write(
                task.field
                    ? new ReadField(first, task.name, task.type)
                    : new Named(task.name, first, second, task.type),
            ),
        );
    }

    // False after a finding.
    follow(
        this: mut<Walk>,
        context: Context,
        root: ExpressionId,
        output: mut<Quotations>,
        reports: mut<Reports>,
    ): boolean {
        this.visit(root);
        while (rowCount(this.tasks) !== 0) {
            const task = popRow(this.tasks);
            if (is<Finish>(task)) {
                this.finish(task, output);
            } else if (is<Nothing>(task)) {
                const type = context.headers.types().existingPrimitive(kindAbsence);
                this.terms.append(output.write(new Written(Scalar.absent(), type)));
            } else {
                const reason = this.open(context, task, output);
                if (reason === null) {
                    continue;
                }
                const node = this.rows.expressions.at(task.id).node;
                reports.report(Finding.hinted(issueAST04, context.bindings.syntax().span(node), null, reason));
                return false;
            }
        }
        return true;
    }
}

// The rows of one arrow. Null after a finding.
export function quotation(
    context: Context,
    arrow: CheckedArrow,
    place: NodeId,
    output: mut<Quotations>,
    reports: mut<Reports>,
): QuotationId | null {
    const body: borrow<TypedBody> = arrow.body;
    let root: TypedStatement = body.rows.statements.at(body.root);
    let action = root.action;
    // A body that is an expression is a list with its return.
    while (is<Sequence>(action) && action.count !== 0) {
        root = body.rows.statements.at(body.rows.child(action, action.count - 1));
        action = root.action;
    }
    const value = is<Return>(action) ? action.value : null;
    if (value === null) {
        reports.report(Finding.hinted(issueAST04, context.bindings.syntax().span(root.node), null, noValue));
        return null;
    }
    const first = output.termCount();
    let walk = new Walk(body.rows);
    if (!walk.follow(context, value, output, reports)) {
        return null;
    }
    const types = context.headers.types();
    let inputs = new IdList<TypeRow>();
    for (let position: uint32 = 0; position < types.parameterCount(arrow.type); position += 1) {
        inputs.append(types.parameterType(arrow.type, position));
    }
    return output.add(place, inputs, first);
}
