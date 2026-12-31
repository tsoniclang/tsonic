import { TextIndex } from "@base/text/text-index";
import type { Intrinsic } from "./intrinsic.js";
import { Uint32Vector } from "@base/identity/uint32-vector";
import {
    operatorAdd,
    operatorBitAnd,
    operatorBitOr,
    operatorBitXor,
    operatorDivide,
    operatorMultiply,
    operatorRemainder,
    operatorShiftLeft,
    operatorShiftRight,
    operatorShiftUnsigned,
    operatorSubtract,
} from "./operator.js";
import { Assign, Binary, Element, Member, Reference } from "./expression.js";
import type { Keyword, IntegerLiteral, WideLiteral, FloatLiteral, TruthLiteral, TextLiteral } from "./literal.js";
import { PairIndex } from "@base/identity/pair-index";
import { Arena } from "@base/identity/arena";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { is, type mut, type uint32 } from "@platform/core";
import type { Binding, Label } from "./binding.js";
import { Block } from "./block.js";
import type { Anonymous, Arrow, Expression, FieldValue } from "./expression.js";
import { type Comment, type Mark, RowMarks } from "./mark.js";
import type { Method, ModuleItem } from "./module.js";
import { Rows } from "./rows.js";
import { Run } from "./run.js";
import { type Case, Constant, type Statement } from "./statement.js";

const referenceBit: uint32 = 1;
const repeatBit: uint32 = 2;
const inertBit: uint32 = 4;
const readBit: uint32 = 8;
const binaryBit: uint32 = 16;
const scalarBit: uint32 = 32;
const calculationBit: uint32 = 64;

const onceBit: uint32 = 1;
const assignedBit: uint32 = 2;

// One output module. Its items are printed in the order in which they were added.
export class Tree {
    readonly home: string;
    bindings: Rows<Binding>;
    spellings: Rows<string>;
    comments: Rows<Comment>;
    lines: Rows<string>;
    private annotated: PairIndex;
    private groups: Rows<Run<Comment>>;
    private deprecated: PairIndex;
    private messages: Rows<string>;
    labels: Rows<Label>;
    expressions: Rows<Expression>;
    private nativeValues: Uint32Vector;
    private fixed: Uint32Vector;
    private writes: Uint32Vector;
    // One for a statement that only fails or does nothing.
    private checks: Uint32Vector;
    fields: Rows<FieldValue>;
    cases: Rows<Case>;
    private statements: Rows<Statement>;
    properties: Rows<string>;
    methods: Rows<Method>;
    items: Rows<ModuleItem>;
    // A mark has a number: one more than its position here. Zero stands for no mark.
    private marks: Arena<Mark>;
    // The number for what is added now.
    current: uint32;
    routine: uint32 | null;
    captures: PairIndex;
    private roots: TextIndex;
    private rootUses: PairIndex;
    private ofExpressions: RowMarks;
    private ofStatements: RowMarks;

    constructor(home: string) {
        this.home = home;
        this.bindings = new Rows<Binding>();
        this.spellings = new Rows<string>();
        this.comments = new Rows<Comment>();
        this.lines = new Rows<string>();
        this.annotated = new PairIndex();
        this.groups = new Rows<Run<Comment>>();
        this.deprecated = new PairIndex();
        this.messages = new Rows<string>();
        this.labels = new Rows<Label>();
        this.expressions = new Rows<Expression>();
        this.nativeValues = new Uint32Vector(0xffff_ffff);
        this.fixed = new Uint32Vector(0xffff_ffff);
        this.writes = new Uint32Vector(0xffff_ffff);
        this.checks = new Uint32Vector(0xffff_ffff);
        this.fields = new Rows<FieldValue>();
        this.cases = new Rows<Case>();
        this.statements = new Rows<Statement>();
        this.properties = new Rows<string>();
        this.methods = new Rows<Method>();
        this.items = new Rows<ModuleItem>();
        this.marks = new Arena<Mark>();
        this.current = 0;
        this.routine = null;
        this.captures = new PairIndex();
        this.roots = new TextIndex(0xffff_ffff);
        this.rootUses = new PairIndex();
        this.ofExpressions = new RowMarks();
        this.ofStatements = new RowMarks();
    }

    requireRoot(this: mut<Tree>, name: string): void {
        const root = this.roots.intern(name);
        const routine = this.routine;
        if (root !== null && routine !== null) {
            this.rootUses.insert(routine, root, 1);
        }
    }

    needsRoot(name: string, routine: uint32 | null): boolean {
        const root = this.roots.lookup(name);
        return root !== null && (routine === null || this.rootUses.lookup(routine, root) !== null);
    }

    settle(this: mut<Tree>, binding: Id<Binding>): void {
        this.fixed.extend(binding.position + 1);
        this.fixed.replace(binding.position, 1);
    }

    settled(binding: Id<Binding>): boolean {
        return binding.position < this.fixed.count() && this.fixed.at(binding.position) !== 0;
    }

    private note(this: mut<Tree>, binding: Id<Binding>, bit: uint32): void {
        this.writes.extend(binding.position + 1);
        const before = this.writes.at(binding.position);
        this.writes.replace(binding.position, before | bit);
    }

    // The declaration has the value, so the binding is a constant unless an assignment targets it.
    declareOnce(this: mut<Tree>, binding: Id<Binding>): void {
        this.note(binding, onceBit);
    }

    // Only the printer asks, when every assignment is in the tree.
    neverAssigned(binding: Id<Binding>): boolean {
        return binding.position < this.writes.count() && this.writes.at(binding.position) === onceBit;
    }

    /** [lld] Magnitude of a nonnegative number literal. Deferred functions have no literal value. */
    magnitude(value: Id<Expression>): uint32 | null {
        if (!this.repeatable(value)) {
            return null;
        }
        const row = this.expressions.at(value);
        return is<IntegerLiteral>(row) && !row.negative ? row.magnitude : null;
    }

    binary(value: Id<Expression>): Binary | null {
        if ((this.nativeValues.at(value.position) & binaryBit) === 0) {
            return null;
        }
        const row = this.expressions.at(value);
        return is<Binary>(row) ? row : null;
    }

    scalar(value: Id<Expression>): boolean {
        return (this.nativeValues.at(value.position) & (scalarBit | inertBit)) !== 0;
    }

    // The writer records native properties at allocation. Only the printer
    // reads a completed expression, including a deferred function body.
    addExpression(this: mut<Tree>, expression: Expression): Id<Expression> {
        let flags: uint32 = 0;
        if (is<Reference>(expression)) {
            const index = expression.binding.position;
            const routine = this.routine;
            if (routine !== null && this.bindings.at(expression.binding).module) {
                this.captures.insert(routine, index, 1);
            }
            flags = referenceBit | inertBit | readBit;
            if (index < this.fixed.count() && this.fixed.at(index) !== 0) {
                flags |= repeatBit;
            }
        } else if (is<Intrinsic>(expression)) {
            this.requireRoot(expression.root);
        } else if (
            is<Keyword>(expression) ||
            is<IntegerLiteral>(expression) ||
            is<WideLiteral>(expression) ||
            is<FloatLiteral>(expression) ||
            is<TextLiteral>(expression) ||
            is<TruthLiteral>(expression)
        ) {
            flags = repeatBit | inertBit | readBit;
        } else if (is<Binary>(expression)) {
            const op = expression.operator;
            flags = binaryBit;
            const plain =
                op.same(operatorAdd) ||
                op.same(operatorSubtract) ||
                op.same(operatorBitAnd) ||
                op.same(operatorBitOr) ||
                op.same(operatorBitXor) ||
                op.same(operatorShiftLeft) ||
                op.same(operatorShiftRight) ||
                op.same(operatorShiftUnsigned);
            if (plain && this.scalar(expression.left) && this.scalar(expression.right)) {
                flags |= scalarBit | readBit;
            }
            // Successful numeric evaluation cannot write a binding. Do not use that
            // weaker property to move division or remainder past a possible fault.
            if (
                (plain || op.same(operatorMultiply) || op.same(operatorDivide) || op.same(operatorRemainder)) &&
                (this.nativeValues.at(expression.left.position) & (inertBit | scalarBit | calculationBit)) !== 0 &&
                (this.nativeValues.at(expression.right.position) & (inertBit | scalarBit | calculationBit)) !== 0
            ) {
                flags |= calculationBit;
            }
        } else if (is<Member>(expression)) {
            flags = this.reads(expression.object) ? readBit : 0;
        } else if (is<Element>(expression)) {
            flags = this.reads(expression.object) && this.reads(expression.index) ? readBit : 0;
        } else if (is<Assign>(expression) && this.isName(expression.target)) {
            const target = this.expressions.at(expression.target);
            if (is<Reference>(target)) {
                this.note(target.binding, assignedBit);
            }
        }
        this.nativeValues.append(flags);
        return this.expressions.add(expression);
    }

    // The same name, for a loan that forbids a replacement of its binding.
    steady(this: mut<Tree>, value: Id<Expression>): Id<Expression> {
        const row = this.expressions.at(value);
        if (!is<Reference>(row)) {
            return value;
        }
        this.nativeValues.append(referenceBit | repeatBit | inertBit | readBit);
        return this.expressions.add(new Reference(row.binding));
    }

    isName(value: Id<Expression>): boolean {
        return (this.nativeValues.at(value.position) & referenceBit) !== 0;
    }

    repeatable(value: Id<Expression>): boolean {
        return (this.nativeValues.at(value.position) & repeatBit) !== 0;
    }

    inert(value: Id<Expression>): boolean {
        return (this.nativeValues.at(value.position) & inertBit) !== 0;
    }

    // Reading names, members and elements has no effect.
    reads(value: Id<Expression>): boolean {
        return (this.nativeValues.at(value.position) & readBit) !== 0;
    }

    check(this: mut<Tree>, statement: Id<Statement>): void {
        this.checks.extend(statement.position + 1);
        this.checks.replace(statement.position, 1);
    }

    checksOnly(statements: IdList<Statement>): boolean {
        for (let i: uint32 = 0; i < statements.count(); i += 1) {
            const id = statements.at(i);
            const row = this.statements.at(id);
            const checks = id.position < this.checks.count() && this.checks.at(id.position) !== 0;
            if (
                !checks &&
                !(is<Constant>(row) && (this.nativeValues.at(row.value.position) & (readBit | calculationBit)) !== 0)
            ) {
                return false;
            }
        }
        return true;
    }

    annotate(this: mut<Tree>, place: uint32, position: uint32, group: IdList<Comment>): void {
        const run = this.comments.run(group);
        this.annotated.insert(place, position, this.groups.add(run).position);
    }

    annotations(place: uint32, position: uint32): Run<Comment> | null {
        const index = this.annotated.lookup(place, position);
        return index === null ? null : this.groups.row(index);
    }

    deprecate(this: mut<Tree>, binding: Id<Binding>, message: string): void {
        this.deprecated.insert(binding.position, 0, this.messages.add(message).position);
    }

    deprecation(binding: Id<Binding>): string | null {
        const index = this.deprecated.lookup(binding.position, 0);
        return index === null ? null : this.messages.row(index);
    }

    // The number of a mark. The same mark twice in a row has one number.
    mark(this: mut<Tree>, mark: Mark): uint32 {
        const count = this.marks.count();
        if (count === 0 || !this.marks.at(new Id<Mark>(count - 1)).same(mark)) {
            this.marks.add(mark);
        }
        return this.marks.count();
    }

    // What is added from now on has the mark with this number.
    from(this: mut<Tree>, number: uint32): void {
        if (number === this.current) {
            return;
        }
        this.ofExpressions.fill(this.expressions.count(), this.current);
        this.ofStatements.fill(this.statements.count(), this.current);
        this.current = number;
    }

    markAt(number: uint32): Mark | null {
        return number === 0 ? null : this.marks.at(new Id<Mark>(number - 1));
    }
    reserveFunction(this: mut<Tree>): Id<Expression> {
        this.nativeValues.append(inertBit);
        return this.expressions.reserve();
    }

    completeFunction(this: mut<Tree>, id: Id<Expression>, value: Arrow | Anonymous): void {
        this.expressions.complete(id, value);
    }

    ofExpression(id: Id<Expression>): uint32 {
        return this.ofExpressions.at(id.position, this.current);
    }
    ofStatement(id: Id<Statement>): uint32 {
        return this.ofStatements.at(id.position, this.current);
    }

    addStatement(this: mut<Tree>, statement: Statement): Id<Statement> {
        return this.statements.add(statement);
    }

    statementAt(id: Id<Statement>): Statement {
        return this.statements.at(id);
    }

    block(this: mut<Tree>, statements: IdList<Statement>): Block {
        const run = this.statements.run(statements);
        return new Block(run.first, run.count);
    }

    identity(block: Block, position: uint32): Id<Statement> {
        return this.statements.item(new Run<Statement>(block.first, block.count), position);
    }

    statement(block: Block, position: uint32): Statement {
        return this.statements.at(this.identity(block, position));
    }
}
