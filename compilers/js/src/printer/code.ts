import type { Id } from "@base/identity/id";
import { numberedName } from "@base/text/digits";
import { TextIndex } from "@base/text/text-index";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "@platform/list";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { decimal } from "../platform/format.js";
import type { Binding, Label } from "../tree/binding.js";
import { Block } from "../tree/block.js";
import {
    Anonymous,
    ArrayBuild,
    Arrow,
    Assign,
    Binary,
    Choice,
    Create,
    Element,
    Invoke,
    Member,
    ObjectBuild,
    Reference,
    Sequence,
    Spread,
    Unary,
    type Expression,
    type YieldValue,
} from "../tree/expression.js";
import { type Intrinsic } from "../tree/intrinsic.js";
import { FloatLiteral, IntegerLiteral, type Keyword, TextLiteral, TruthLiteral, WideLiteral } from "../tree/literal.js";
import { operatorCoalesce, operatorNegate } from "../tree/operator.js";
import {
    accessStrength,
    assignmentStrength,
    coalesceStrength,
    bitOrStrength,
    bitAndStrength,
    shiftStrength,
    sequenceStrength,
    unaryStrength,
    primaryStrength,
} from "../tree/precedence.js";
import type { ClassItem } from "../tree/module.js";
import type { Routine } from "../tree/routine.js";
import type { Run } from "../tree/run.js";
import {
    Break,
    Caught,
    ArrayPattern,
    Constant,
    Continue,
    DoWhile,
    Evaluate,
    type Finalized,
    ForOf,
    type Group,
    If,
    Protect,
    Raise,
    Repeat,
    Return,
    Switch,
    Variable,
    type Statement,
} from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { Names } from "./names.js";
import { floatText, wideText } from "./numbers.js";
import { leftStrength, objectStrength, rightStrength, strength } from "./strength.js";
import { afterNote, beforeNote, classNote, declarationNote, fieldNote } from "../tree/mark.js";
import { comments, deprecation, labelEscape, memberName, quote } from "./words.js";
import { Writer } from "./writer.js";

class ActiveLabel {
    readonly id: Id<Label>;
    readonly name: string;

    constructor(id: Id<Label>, name: string) {
        this.id = id;
        this.name = name;
    }
}

// Expressions, statements and functions contain each other, so one class prints them.
export class Code {
    private readonly tree: borrow<Tree>;
    names: Names;
    out: Writer;
    // The unfinished left operands of all open expressions, outermost first.
    private spine: IdList<Expression>;
    private wrapped: Uint32Vector;
    private labels: List<ActiveLabel>;
    private authored: TextIndex;

    constructor(tree: Tree) {
        this.tree = tree;
        this.names = new Names(tree.bindings.count());
        this.out = new Writer(tree.home);
        this.spine = new IdList<Expression>();
        this.wrapped = new Uint32Vector(0xffff_ffff);
        this.labels = createList<ActiveLabel>();
        this.authored = new TextIndex(0xffff_ffff);
        for (let i: uint32 = 0; i < tree.labels.count(); i += 1) {
            const wanted = tree.labels.row(i).wanted;
            if (wanted !== null && memberName(wanted) && labelEscape(wanted) === null) {
                this.authored.intern(wanted);
            }
        }
    }

    declare(this: mut<Code>, binding: Id<Binding>): void {
        this.names.add(binding);
    }

    assign(this: mut<Code>, mark: uint32): void {
        this.names.assign(mark, this.tree);
    }
    name(this: mut<Code>, binding: Id<Binding>): void {
        this.out.text(this.names.of(binding));
    }

    note(this: mut<Code>, binding: Id<Binding>, line: boolean): void {
        comments(this.out, this.tree, declarationNote, binding.position, !line);
        const message = this.tree.deprecation(binding);
        if (message === null) {
            return;
        }
        deprecation(this.out, null, message);
        if (line) {
            this.out.line();
        } else {
            this.out.text(" ");
        }
    }

    // The text that follows comes from this row.
    private fromExpression(this: mut<Code>, id: Id<Expression>): void {
        const number = this.tree.ofExpression(id);
        this.out.mark(number, this.tree.markAt(number));
    }
    private fromStatement(this: mut<Code>, id: Id<Statement>): void {
        const number = this.tree.ofStatement(id);
        this.out.mark(number, this.tree.markAt(number));
    }

    // An error names the place of the last name before the inputs of a call, or that of the parenthesis if there is none.
    private called(this: mut<Code>, mark: uint32): void {
        const count = this.spine.count();
        if (count === mark) {
            return;
        }
        const id = this.spine.at(count - 1);
        if (is<Invoke>(this.tree.expressions.at(id))) {
            this.fromExpression(id);
        }
    }

    // The operand that begins the text of an expression.
    private first(row: Expression): Id<Expression> | null {
        if (is<Binary>(row)) {
            return row.left;
        }
        if (is<Member>(row)) {
            return row.object;
        }
        if (is<Element>(row)) {
            return row.object;
        }
        if (is<Invoke>(row)) {
            return row.callee;
        }
        if (is<Choice>(row)) {
            return row.test;
        }
        if (is<Assign>(row)) {
            return row.target;
        }
        return null;
    }

    private firstStrength(row: Expression, child: Expression): uint32 {
        if (is<Binary>(row)) {
            return leftStrength(row, child);
        }
        if (is<Member>(row)) {
            return objectStrength(child);
        }
        if (is<Choice>(row)) {
            return coalesceStrength;
        }
        return accessStrength;
    }

    // Left operands are followed by a loop, so a long chain needs no stack.
    expression(this: mut<Code>, id: Id<Expression>, least: uint32): void {
        const mark = this.spine.count();
        let current = id;
        let needed = least;
        while (true) {
            const row = this.tree.expressions.at(current);
            const wrap = strength(row) < needed;
            if (wrap) {
                this.out.text("(");
            }
            const next = this.first(row);
            if (next === null) {
                if (is<Reference>(row) || is<Intrinsic>(row)) {
                    this.called(mark);
                }
                this.leaf(current);
                if (wrap) {
                    this.out.text(")");
                }
                break;
            }
            this.spine.append(current);
            this.wrapped.append(wrap ? 1 : 0);
            needed = this.firstStrength(row, this.tree.expressions.at(next));
            current = next;
        }
        while (this.spine.count() !== mark) {
            const id = this.spine.pop();
            this.rest(id, mark);
            if (this.wrapped.pop() !== 0) {
                this.out.text(")");
            }
        }
    }

    private rest(this: mut<Code>, id: Id<Expression>, mark: uint32): void {
        const row = this.tree.expressions.at(id);
        if (is<Binary>(row)) {
            this.out.text(" ");
            this.out.text(row.operator.text);
            this.out.text(" ");
            return this.expression(row.right, rightStrength(row));
        }
        if (is<Member>(row)) {
            return this.member(row.name, mark);
        }
        if (is<Element>(row)) {
            this.out.text("[");
            this.expression(row.index, sequenceStrength);
            return this.out.text("]");
        }
        if (is<Invoke>(row)) {
            this.fromExpression(id);
            this.out.text("(");
            this.list(row.inputs);
            return this.out.text(")");
        }
        if (is<Choice>(row)) {
            return this.alternatives(row);
        }
        if (is<Assign>(row)) {
            const target = this.tree.expressions.at(row.target);
            const value = this.tree.expressions.at(row.value);
            if (is<Binary>(value)) {
                const level = value.operator.strength;
                const left = this.tree.expressions.at(value.left);
                const local = is<Reference>(target) && is<Reference>(left) && left.binding.same(target.binding);
                const field =
                    is<Member>(target) &&
                    is<Member>(left) &&
                    left.object.same(target.object) &&
                    left.name === target.name &&
                    this.tree.inert(target.object);
                if (
                    ((local || field) &&
                        (level >= shiftStrength || (level >= bitOrStrength && level <= bitAndStrength))) ||
                    (local && value.operator.same(operatorCoalesce))
                ) {
                    this.out.text(" ");
                    this.out.text(value.operator.text);
                    this.out.text("= ");
                    return this.expression(value.right, assignmentStrength);
                }
            }
            this.out.text(" = ");
            this.expression(row.value, assignmentStrength);
        }
    }

    // The first test has already been printed by the left operand loop.
    private alternatives(this: mut<Code>, first: Choice): void {
        let row = first;
        while (true) {
            this.out.text(" ? ");
            this.expression(row.yes, assignmentStrength);
            this.out.text(" : ");
            const next = this.tree.expressions.at(row.no);
            if (!is<Choice>(next)) {
                return this.expression(row.no, assignmentStrength);
            }
            this.expression(next.test, coalesceStrength);
            row = next;
        }
    }

    private member(this: mut<Code>, name: string, mark: uint32): void {
        if (memberName(name)) {
            this.out.text(".");
            this.called(mark);
            return this.out.text(name);
        }
        this.out.text("[");
        quote(this.out, name);
        this.out.text("]");
    }

    private list(this: mut<Code>, items: Run<Expression>): void {
        for (let position: uint32 = 0; position < items.count; position += 1) {
            if (position !== 0) {
                this.out.text(", ");
            }
            const item = this.tree.expressions.item(items, position);
            this.expression(item, assignmentStrength);
        }
    }

    private leaf(this: mut<Code>, id: Id<Expression>): void {
        const row = this.tree.expressions.at(id);
        if (is<Reference>(row)) {
            return this.name(row.binding);
        }
        if (is<Intrinsic>(row)) {
            return this.intrinsic(row);
        }
        if (is<IntegerLiteral>(row)) {
            if (row.negative && row.magnitude !== 0) {
                this.out.text("-");
            }
            return this.out.text(decimal(row.magnitude));
        }
        if (is<TextLiteral>(row)) {
            return quote(this.out, row.value);
        }
        if (is<TruthLiteral>(row)) {
            return this.out.text(row.value ? "true" : "false");
        }
        if (is<Keyword>(row)) {
            return this.out.text(row.text);
        }
        if (is<FloatLiteral>(row)) {
            return this.out.text(floatText(row));
        }
        if (is<WideLiteral>(row)) {
            this.out.text(wideText(row));
            return this.out.text("n");
        }
        if (is<Unary>(row)) {
            return this.unary(row);
        }
        if (is<Create>(row)) {
            this.fromExpression(id);
            this.out.text("new ");
            this.expression(row.callee, accessStrength);
            this.out.text("(");
            this.list(row.inputs);
            return this.out.text(")");
        }
        if (is<Sequence>(row)) {
            return this.list(row.items);
        }
        if (is<ArrayBuild>(row)) {
            this.out.text("[");
            this.list(row.items);
            return this.out.text("]");
        }
        if (is<ObjectBuild>(row)) {
            return this.object(row);
        }
        if (is<Arrow>(row)) {
            return this.arrow(row);
        }
        if (is<Anonymous>(row)) {
            if (row.form.waits) {
                this.out.text("async ");
            }
            this.out.text(row.form.star ? "function* " : "function ");
            return this.routine(row.routine);
        }
        if (is<Spread>(row)) {
            this.out.text("...");
            return this.expression(row.value, assignmentStrength);
        }
        if (is<YieldValue>(row)) {
            this.suspend(row);
        }
    }

    private suspend(this: mut<Code>, row: YieldValue): void {
        this.out.text("yield ");
        this.expression(row.value, assignmentStrength);
    }

    private intrinsic(this: mut<Code>, row: Intrinsic): void {
        this.out.text(row.root);
        const member = row.member;
        if (member === null) {
            return;
        }
        this.out.text(".");
        this.out.text(member);
    }

    // Two minus signs in a row would be a decrement.
    private unary(this: mut<Code>, row: Unary): void {
        this.out.text(row.operator.text);
        const operand = this.tree.expressions.at(row.operand);
        const negative = is<Unary>(operand)
            ? operand.operator.same(operatorNegate)
            : is<IntegerLiteral>(operand) || is<WideLiteral>(operand) || is<FloatLiteral>(operand);
        this.expression(row.operand, row.operator.same(operatorNegate) && negative ? primaryStrength : unaryStrength);
    }

    private object(this: mut<Code>, row: ObjectBuild): void {
        if (row.fields.count === 0) {
            return this.out.text("{}");
        }
        this.out.text("{ ");
        for (let position: uint32 = 0; position < row.fields.count; position += 1) {
            if (position !== 0) {
                this.out.text(", ");
            }
            const field = this.tree.fields.at(this.tree.fields.item(row.fields, position));
            this.key(field.name);
            this.out.text(": ");
            this.expression(field.value, assignmentStrength);
        }
        this.out.text(" }");
    }

    // The plain key __proto__ would set the prototype.
    private key(this: mut<Code>, name: string): void {
        if (name === "__proto__") {
            return this.out.text('["__proto__"]');
        }
        if (memberName(name)) {
            return this.out.text(name);
        }
        quote(this.out, name);
    }

    private parameters(this: mut<Code>, routine: Routine, rest: boolean): void {
        const mark = this.names.enter();
        for (let i: uint32 = 0; i < routine.parameters.count; i += 1) {
            const binding = this.tree.bindings.item(routine.parameters, i);
            this.declare(binding);
        }
        this.assign(mark);
        this.out.text("(");
        for (let position: uint32 = 0; position < routine.parameters.count; position += 1) {
            if (position !== 0) {
                this.out.text(", ");
            }
            const binding = this.tree.bindings.item(routine.parameters, position);
            this.note(binding, false);
            if (rest && position + 1 === routine.parameters.count) {
                this.out.text("...");
            }
            this.name(binding);
        }
        this.out.text(")");
    }

    classItem(this: mut<Code>, item: ClassItem): void {
        comments(this.out, this.tree, classNote, item.maker.binding.position, false);
        this.out.text("class ");
        this.name(item.maker.binding);
        this.out.text(" ");
        this.out.open();
        for (let i: uint32 = 0; i < item.fields.count; i += 1) {
            this.out.line();
            const field = this.tree.properties.item(item.fields, i);
            comments(this.out, this.tree, fieldNote, field.position, false);
            const name = this.tree.properties.at(field);
            this.key(name);
            this.out.text(";");
        }
        if (item.fields.count !== 0) {
            this.out.breakLine();
        }
        this.out.line();
        this.note(item.maker.binding, true);
        this.out.text("constructor");
        this.routine(item.maker.routine);
        for (let i: uint32 = 0; i < item.methods.count; i += 1) {
            const method = this.tree.methods.at(this.tree.methods.item(item.methods, i));
            this.out.breakLine();
            this.out.line();
            this.note(method.body.binding, true);
            if (method.body.form.waits) {
                this.out.text("async ");
            }
            if (method.body.form.star) {
                this.out.text("*");
            }
            const name = method.name;
            if (name === null) {
                this.out.text("[Symbol.iterator]");
            } else {
                this.key(name);
            }
            this.routine(method.body.routine);
        }
        this.out.close();
    }

    routine(this: mut<Code>, routine: Routine): void {
        const mark = this.names.enter();
        this.parameters(routine, false);
        this.out.text(" ");
        this.body(routine.body);
        this.names.leave(mark);
    }

    private arrow(this: mut<Code>, row: Arrow): void {
        const routine = row.routine;
        const mark = this.names.enter();
        if (row.waits) {
            this.out.text("async ");
        }
        this.parameters(routine, row.rest);
        this.out.text(" => ");
        const value = this.result(routine.body);
        if (value === null) {
            this.body(routine.body);
        } else {
            const only = this.tree.identity(routine.body, 0);
            this.fromStatement(only);
            this.guarded(value, assignmentStrength);
        }
        this.names.leave(mark);
    }

    private result(body: Block): Id<Expression> | null {
        if (body.count !== 1) {
            return null;
        }
        const only = this.tree.statement(body, 0);
        return is<Return>(only) && !this.hasNote(this.tree.identity(body, 0)) ? only.value : null;
    }

    // At this place an object would be read as a block, and a function as a declaration.
    private guarded(this: mut<Code>, id: Id<Expression>, least: uint32): void {
        let current = id;
        while (true) {
            const row = this.tree.expressions.at(current);
            const next = is<Sequence>(row) ? this.tree.expressions.item(row.items, 0) : this.first(row);
            if (next === null) {
                break;
            }
            current = next;
        }
        const start = this.tree.expressions.at(current);
        const ambiguous = is<ObjectBuild>(start) || is<Anonymous>(start);
        this.expression(id, ambiguous ? primaryStrength + 1 : least);
    }

    private body(this: mut<Code>, block: Block): void {
        if (block.count !== 0) {
            const last = this.tree.statement(block, block.count - 1);
            if (is<Return>(last) && last.value === null && !this.hasNote(this.tree.identity(block, block.count - 1))) {
                return this.block(new Block(block.first, block.count - 1));
            }
        }
        this.block(block);
    }

    block(this: mut<Code>, block: Block): void {
        if (block.count === 0) {
            return this.out.text("{}");
        }
        const mark = this.names.enter();
        this.open(block, block.count);
        this.out.close();
        this.names.leave(mark);
    }

    private open(this: mut<Code>, block: Block, end: uint32): void {
        const mark = this.names.enter();
        for (let position: uint32 = 0; position < block.count; position += 1) {
            const row = this.tree.statement(block, position);
            if (is<Constant>(row)) {
                this.declare(row.binding);
            } else if (is<ArrayPattern>(row)) {
                for (let i: uint32 = 0; i < row.bindings.count; i += 1) {
                    const binding = this.tree.bindings.item(row.bindings, i);
                    this.declare(binding);
                }
            } else if (is<Variable>(row)) {
                this.declare(row.binding);
            }
        }
        this.assign(mark);
        this.out.open();
        for (let position: uint32 = 0; position < end; position += 1) {
            this.out.line();
            const id = this.tree.identity(block, position);
            this.statement(id);
        }
    }

    private hasNote(id: Id<Statement>): boolean {
        return (
            this.tree.annotations(beforeNote, id.position) !== null ||
            this.tree.annotations(afterNote, id.position) !== null
        );
    }

    private statement(this: mut<Code>, id: Id<Statement>): void {
        comments(this.out, this.tree, beforeNote, id.position, false);
        this.instruction(id);
        comments(this.out, this.tree, afterNote, id.position, true);
    }

    private instruction(this: mut<Code>, id: Id<Statement>): void {
        this.fromStatement(id);
        const row = this.tree.statementAt(id);
        if (is<Evaluate>(row)) {
            return this.evaluate(row.value);
        }
        if (is<Constant>(row)) {
            return this.constant(row.binding, row.value);
        }
        if (is<ArrayPattern>(row)) {
            return this.arrayPattern(row);
        }
        if (is<Variable>(row)) {
            return this.variable(row);
        }
        if (is<If>(row)) {
            return this.branch(row);
        }
        if (is<Switch>(row)) {
            return this.cases(row);
        }
        if (is<Return>(row)) {
            return this.simple("return", row.value);
        }
        if (is<Raise>(row)) {
            return this.simple("throw", row.value);
        }
        if (is<ForOf>(row)) {
            return this.forOf(row);
        }
        if (is<Repeat>(row)) {
            return this.repeat(row);
        }
        if (is<DoWhile>(row)) {
            return this.doWhile(row);
        }
        if (is<Break>(row)) {
            return this.jump("break", row.label);
        }
        if (is<Continue>(row)) {
            return this.jump("continue", row.label);
        }
        if (is<Protect>(row)) {
            return this.protect(row);
        }
        this.group(row);
    }

    constant(this: mut<Code>, binding: Id<Binding>, value: Id<Expression>): void {
        this.out.text("const ");
        this.name(binding);
        this.out.text(" = ");
        this.expression(value, assignmentStrength);
        this.out.text(";");
    }

    private arrayPattern(this: mut<Code>, row: ArrayPattern): void {
        this.out.text("const [");
        for (let i: uint32 = 0; i < row.bindings.count; i += 1) {
            if (i !== 0) {
                this.out.text(", ");
            }
            if (row.rest && i + 1 === row.bindings.count) {
                this.out.text("...");
            }
            const binding = this.tree.bindings.item(row.bindings, i);
            this.name(binding);
        }
        this.out.text("] = ");
        this.expression(row.value, assignmentStrength);
        this.out.text(";");
    }

    private variable(this: mut<Code>, row: Variable): void {
        const value = row.value;
        this.out.text(value !== null && this.tree.neverAssigned(row.binding) ? "const " : "let ");
        this.name(row.binding);
        if (value !== null) {
            this.out.text(" = ");
            this.expression(value, assignmentStrength);
        }
        this.out.text(";");
    }

    private simple(this: mut<Code>, word: string, value: Id<Expression> | null): void {
        this.out.text(word);
        if (value !== null) {
            this.out.text(" ");
            this.expression(value, sequenceStrength);
        }
        this.out.text(";");
    }

    private label(this: mut<Code>, label: Id<Label>): void {
        for (let i = rowCount(this.labels); i > 0; i -= 1) {
            const active = rowAt(this.labels, i - 1);
            if (active.id.position === label.position) {
                return this.out.text(active.name);
            }
        }
        throw new Error("Jump outside its labelled loop");
    }

    private taken(name: string): boolean {
        for (let i: uint32 = 0; i < rowCount(this.labels); i += 1) {
            if (rowAt(this.labels, i).name === name) {
                return true;
            }
        }
        return false;
    }

    private jump(this: mut<Code>, word: string, label: Id<Label> | null): void {
        this.out.text(word);
        if (label !== null) {
            this.out.text(" ");
            this.label(label);
        }
        this.out.text(";");
    }

    private marked(this: mut<Code>, label: Id<Label> | null): void {
        if (label === null) {
            return;
        }
        const wanted = this.tree.labels.at(label).wanted;
        const base = wanted !== null && memberName(wanted) ? (labelEscape(wanted) ?? wanted) : "loop";
        let name = base;
        let next: uint32 = 2;
        while (this.taken(name) || ((wanted === null || name !== wanted) && this.authored.lookup(name) !== null)) {
            name = numberedName(base, next);
            next += 1;
        }
        appendRow(this.labels, new ActiveLabel(label, name));
        this.out.text(name);
        this.out.text(": ");
    }

    // Only the last in a run of labels has a body.
    private cases(this: mut<Code>, row: Switch): void {
        this.out.text("switch (");
        this.expression(row.value, sequenceStrength);
        this.out.text(") ");
        this.out.open();
        let id = row.first;
        while (true) {
            const arm = this.tree.cases.at(id);
            this.out.line();
            this.out.text("case ");
            this.expression(arm.key, sequenceStrength);
            this.out.text(":");
            const body = arm.body;
            if (body !== null) {
                this.out.text(" ");
                this.caseBody(body, true);
            }
            const next = arm.next;
            if (next === null) {
                break;
            }
            id = next;
        }
        const otherwise = row.otherwise;
        if (otherwise !== null) {
            this.out.line();
            this.out.text("default: ");
            this.caseBody(otherwise, false);
        }
        this.out.close();
    }

    private caseBody(this: mut<Code>, body: Block, stop: boolean): void {
        const last = body.count === 0 ? null : this.tree.statement(body, body.count - 1);
        if (last !== null && is<Return | Raise | Continue | Break>(last)) {
            if (body.count === 1) {
                const id = this.tree.identity(body, 0);
                this.statement(id);
            } else {
                this.block(body);
            }
            return;
        }
        this.block(body);
        if (stop) {
            this.out.text(" break;");
        }
    }

    private branch(this: mut<Code>, first: If): void {
        const mark = this.names.enter();
        let opened: uint32 = 0;
        let row = first;
        while (true) {
            this.out.text("if (");
            this.expression(row.test, sequenceStrength);
            this.out.text(") ");
            this.block(row.yes);
            const no = row.no;
            if (no === null) {
                break;
            }
            this.out.text(" else ");
            const last = no.count === 0 ? null : this.tree.statement(no, no.count - 1);
            if (last === null || !is<If>(last) || this.hasNote(this.tree.identity(no, no.count - 1))) {
                this.block(no);
                break;
            }
            if (no.count > 1) {
                this.open(no, no.count - 1);
                this.out.line();
                opened += 1;
            }
            const next = this.tree.identity(no, no.count - 1);
            this.fromStatement(next);
            row = last;
        }
        while (opened !== 0) {
            this.out.close();
            opened -= 1;
        }
        this.names.leave(mark);
    }

    private forOf(this: mut<Code>, row: ForOf): void {
        this.marked(row.label);
        const mark = this.names.enter();
        this.declare(row.item);
        this.assign(mark);
        this.out.text(row.waits ? "for await (const " : "for (const ");
        this.name(row.item);
        this.out.text(" of ");
        this.expression(row.sequence, assignmentStrength);
        this.out.text(") ");
        this.block(row.body);
        this.names.leave(mark);
        if (row.label !== null) {
            popRow(this.labels);
        }
    }

    private repeat(this: mut<Code>, row: Repeat): void {
        this.marked(row.label);
        const test = row.test;
        const step = row.step;
        const initial = row.initial;
        const mark = this.names.enter();
        if (step === null && initial === null) {
            this.out.text("while (");
            if (test === null) {
                this.out.text("true");
            } else {
                this.expression(test, sequenceStrength);
            }
        } else {
            this.out.text("for (");
            if (initial !== null) {
                this.declare(initial.binding);
                this.assign(mark);
                this.out.text("let ");
                this.name(initial.binding);
                const value = initial.value;
                if (value !== null) {
                    this.out.text(" = ");
                    this.expression(value, assignmentStrength);
                }
            }
            this.out.text("; ");
            if (test !== null) {
                this.expression(test, sequenceStrength);
            }
            this.out.text("; ");
            if (step !== null) {
                this.expression(step, sequenceStrength);
            } else if (initial !== null) {
                this.name(initial.binding);
                this.out.text("++");
            }
        }
        this.out.text(") ");
        this.block(row.body);
        this.names.leave(mark);
        if (row.label !== null) {
            popRow(this.labels);
        }
    }

    private doWhile(this: mut<Code>, row: DoWhile): void {
        this.marked(row.label);
        this.out.text("do ");
        this.block(row.body);
        this.out.text(" while (");
        this.expression(row.test, sequenceStrength);
        this.out.text(");");
        if (row.label !== null) {
            popRow(this.labels);
        }
    }

    private protect(this: mut<Code>, row: Protect): void {
        this.out.text("try ");
        this.block(row.body);
        const exit = row.exit;
        if (is<Caught>(exit)) {
            this.caught(exit);
        } else {
            this.finalized(exit);
        }
    }

    private caught(this: mut<Code>, exit: Caught): void {
        const mark = this.names.enter();
        this.out.text(" catch ");
        const binding = exit.binding;
        if (binding !== null) {
            this.declare(binding);
            this.assign(mark);
            this.out.text("(");
            this.name(binding);
            this.out.text(") ");
        }
        this.block(exit.handler);
        this.names.leave(mark);
        const finalizer = exit.finalizer;
        if (finalizer === null) {
            return;
        }
        this.out.text(" finally ");
        this.block(finalizer);
    }

    private finalized(this: mut<Code>, exit: Finalized): void {
        this.out.text(" finally ");
        this.block(exit.finalizer);
    }

    private group(this: mut<Code>, row: Group): void {
        this.marked(row.label);
        this.block(row.body);
        if (row.label !== null) {
            popRow(this.labels);
        }
    }

    evaluate(this: mut<Code>, value: Id<Expression>): void {
        this.guarded(value, sequenceStrength);
        this.out.text(";");
    }
}
