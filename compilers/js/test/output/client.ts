import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { move, type mut, type uint32 } from "tsonic/core";
import { Error } from "tsonic/resources";
import { appendRow, createList, rowAt, type List } from "@platform/list";
import { JavaScriptFile } from "../../src/project/files.js";
import { RuntimeFiles } from "../../src/runtime/files.js";
import { startModule } from "../../src/project/start.js";
import { type PrintedModule, printModule } from "../../src/printer/module.js";
import { Binding, Label } from "../../src/tree/binding.js";
import type { Block } from "../../src/tree/block.js";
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
    FieldValue,
    ObjectBuild,
    Reference,
    Sequence,
    Unary,
    YieldValue,
    type Expression,
} from "../../src/tree/expression.js";
import { intrinsicArray, intrinsicImul } from "../../src/tree/intrinsic.js";
import {
    FloatLiteral,
    IntegerLiteral,
    keywordEmpty,
    keywordNull,
    keywordThis,
    TextLiteral,
    TruthLiteral,
    WideLiteral,
} from "../../src/tree/literal.js";
import { runtimeBounds, runtimeExchange, machineAllocate } from "../../src/runtime/catalog.js";
import { Mark } from "../../src/tree/mark.js";
import { ConstantItem, Export, FunctionItem, Import, Reexport, StartItem } from "../../src/tree/module.js";
import {
    type BinaryOperator,
    type UnaryOperator,
    operatorAdd,
    operatorSubtract,
    operatorMultiply,
    operatorDivide,
    operatorRemainder,
    operatorPower,
    operatorBitAnd,
    operatorBitOr,
    operatorBitXor,
    operatorShiftLeft,
    operatorShiftRight,
    operatorShiftUnsigned,
    operatorEqual,
    operatorNotEqual,
    operatorLess,
    operatorLessEqual,
    operatorGreater,
    operatorGreaterEqual,
    operatorAnd,
    operatorOr,
    operatorCoalesce,
    operatorNegate,
    operatorNot,
    operatorComplement,
    operatorTypeof,
} from "../../src/tree/operator.js";
import { generatorRoutine, plainRoutine, Routine, type RoutineForm } from "../../src/tree/routine.js";
import {
    Break,
    Caught,
    Constant,
    Continue,
    DoWhile,
    Evaluate,
    Finalized,
    Group,
    If,
    Protect,
    Raise,
    Repeat,
    Return,
    Tail,
    Variable,
    type Statement,
} from "../../src/tree/statement.js";
import { Rows } from "../../src/tree/rows.js";
import type { Run } from "../../src/tree/run.js";
import { Tree } from "../../src/tree/tree.js";

// Builds a tree from plain numbers and texts, so that the tests can generate any tree.
// A list is gathered first and taken by the next row that needs it.
export class Builder {
    tree: Tree;
    values: IdList<Expression>;
    fields: IdList<FieldValue>;
    parameters: IdList<Binding>;
    statements: IdList<Statement>;
    blocks: Rows<Block>;

    constructor() {
        this.tree = new Tree("main.ts");
        this.values = new IdList<Expression>();
        this.fields = new IdList<FieldValue>();
        this.parameters = new IdList<Binding>();
        this.statements = new IdList<Statement>();
        this.blocks = new Rows<Block>();
    }
}

function expression(position: uint32): Id<Expression> {
    return new Id<Expression>(position);
}
function optional(position: uint32 | null): Id<Expression> | null {
    return position === null ? null : new Id<Expression>(position);
}
function binding(position: uint32): Id<Binding> {
    return new Id<Binding>(position);
}
function target(position: uint32 | null): Id<Label> | null {
    return position === null ? null : new Id<Label>(position);
}
function block(builder: Builder, position: uint32): Block {
    return builder.blocks.at(new Id<Block>(position));
}
function maybe(builder: Builder, position: uint32 | null): Block | null {
    return position === null ? null : block(builder, position);
}
function form(star: boolean): RoutineForm {
    return star ? generatorRoutine : plainRoutine;
}

function binaryOperator(text: string): BinaryOperator {
    if (text === "+") {
        return operatorAdd;
    }
    if (text === "-") {
        return operatorSubtract;
    }
    if (text === "*") {
        return operatorMultiply;
    }
    if (text === "/") {
        return operatorDivide;
    }
    if (text === "%") {
        return operatorRemainder;
    }
    if (text === "**") {
        return operatorPower;
    }
    if (text === "&") {
        return operatorBitAnd;
    }
    if (text === "|") {
        return operatorBitOr;
    }
    if (text === "^") {
        return operatorBitXor;
    }
    if (text === "<<") {
        return operatorShiftLeft;
    }
    if (text === ">>") {
        return operatorShiftRight;
    }
    if (text === ">>>") {
        return operatorShiftUnsigned;
    }
    if (text === "===") {
        return operatorEqual;
    }
    if (text === "!==") {
        return operatorNotEqual;
    }
    if (text === "<") {
        return operatorLess;
    }
    if (text === "<=") {
        return operatorLessEqual;
    }
    if (text === ">") {
        return operatorGreater;
    }
    if (text === ">=") {
        return operatorGreaterEqual;
    }
    if (text === "&&") {
        return operatorAnd;
    }
    if (text === "||") {
        return operatorOr;
    }
    if (text === "??") {
        return operatorCoalesce;
    }
    throw new Error("Unknown operator");
}

function unaryOperator(text: string): UnaryOperator {
    if (text === "-") {
        return operatorNegate;
    }
    if (text === "!") {
        return operatorNot;
    }
    if (text === "~") {
        return operatorComplement;
    }
    if (text === "typeof") {
        return operatorTypeof;
    }
    throw new Error("Unknown operator");
}

export function createBuilder(): Builder {
    return new Builder();
}
export function print(builder: Builder): PrintedModule {
    return printModule(builder.tree);
}
// What is added from now on comes from this place, or from none for zero.
export function mark(builder: mut<Builder>, line: uint32, column: uint32, source: string): uint32 {
    return builder.tree.mark(new Mark(source, line, column));
}
export function from(builder: mut<Builder>, number: uint32): void {
    builder.tree.from(number);
}

export function gatherValue(builder: mut<Builder>, id: uint32): void {
    builder.values.append(expression(id));
}
export function gatherParameter(builder: mut<Builder>, id: uint32): void {
    builder.parameters.append(binding(id));
}
export function gatherField(builder: mut<Builder>, name: string, id: uint32): void {
    builder.fields.append(builder.tree.fields.add(new FieldValue(name, expression(id))));
}

function takeValues(builder: mut<Builder>): Run<Expression> {
    const run = builder.tree.expressions.run(builder.values);
    builder.values.clear();
    return run;
}

function takeRoutine(builder: mut<Builder>, body: uint32): Routine {
    const run = builder.tree.bindings.run(builder.parameters);
    builder.parameters.clear();
    return new Routine(run, block(builder, body));
}

export function takeBlock(builder: mut<Builder>): uint32 {
    const made = builder.tree.block(builder.statements);
    builder.statements.clear();
    return builder.blocks.add(made).position;
}

export function nameBinding(builder: mut<Builder>, wanted: string | null): uint32 {
    return builder.tree.bindings.add(new Binding(wanted)).position;
}
export function newLabel(builder: mut<Builder>): uint32 {
    return builder.tree.labels.add(new Label()).position;
}

export function reference(builder: mut<Builder>, id: uint32): uint32 {
    return builder.tree.expressions.add(new Reference(binding(id))).position;
}
export function imul(builder: mut<Builder>): uint32 {
    return builder.tree.expressions.add(intrinsicImul).position;
}
export function nothing(builder: mut<Builder>, empty: boolean): uint32 {
    return builder.tree.expressions.add(empty ? keywordEmpty : keywordNull).position;
}
export function text(builder: mut<Builder>, content: string): uint32 {
    return builder.tree.expressions.add(new TextLiteral(content)).position;
}
export function truth(builder: mut<Builder>, content: boolean): uint32 {
    return builder.tree.expressions.add(new TruthLiteral(content)).position;
}
export function integer(builder: mut<Builder>, negative: boolean, magnitude: uint32): uint32 {
    return builder.tree.expressions.add(new IntegerLiteral(negative, magnitude)).position;
}
export function wide(builder: mut<Builder>, high: uint32, low: uint32, signed: boolean): uint32 {
    return builder.tree.expressions.add(new WideLiteral(high, low, signed)).position;
}
export function float(builder: mut<Builder>, high: uint32, low: uint32, single: boolean): uint32 {
    return builder.tree.expressions.add(new FloatLiteral(high, low, single)).position;
}
export function member(builder: mut<Builder>, object: uint32, name: string): uint32 {
    return builder.tree.expressions.add(new Member(expression(object), name)).position;
}
export function element(builder: mut<Builder>, object: uint32, index: uint32): uint32 {
    return builder.tree.expressions.add(new Element(expression(object), expression(index))).position;
}
export function unary(builder: mut<Builder>, operator: string, operand: uint32): uint32 {
    return builder.tree.expressions.add(new Unary(unaryOperator(operator), expression(operand))).position;
}
export function binary(builder: mut<Builder>, operator: string, left: uint32, right: uint32): uint32 {
    return builder.tree.expressions.add(new Binary(binaryOperator(operator), expression(left), expression(right)))
        .position;
}
export function choice(builder: mut<Builder>, test: uint32, yes: uint32, no: uint32): uint32 {
    return builder.tree.expressions.add(new Choice(expression(test), expression(yes), expression(no))).position;
}
export function assign(builder: mut<Builder>, to: uint32, from: uint32): uint32 {
    return builder.tree.expressions.add(new Assign(expression(to), expression(from))).position;
}
export function suspend(builder: mut<Builder>, result: uint32 | null): uint32 {
    return builder.tree.expressions.add(new YieldValue(optional(result))).position;
}
export function invoke(builder: mut<Builder>, callee: uint32): uint32 {
    const items = takeValues(builder);
    return builder.tree.expressions.add(new Invoke(expression(callee), items)).position;
}
export function create(builder: mut<Builder>, callee: uint32): uint32 {
    const items = takeValues(builder);
    const target = builder.tree.expressions.add(new Reference(binding(callee)));
    return builder.tree.expressions.add(new Create(target, items)).position;
}
export function self(builder: mut<Builder>): uint32 {
    return builder.tree.expressions.add(keywordThis).position;
}
export function createArray(builder: mut<Builder>): uint32 {
    const items = takeValues(builder);
    const target = builder.tree.expressions.add(intrinsicArray);
    return builder.tree.expressions.add(new Create(target, items)).position;
}
export function sequence(builder: mut<Builder>): uint32 {
    const items = takeValues(builder);
    return builder.tree.expressions.add(new Sequence(items)).position;
}
export function array(builder: mut<Builder>): uint32 {
    const items = takeValues(builder);
    return builder.tree.expressions.add(new ArrayBuild(items)).position;
}
export function object(builder: mut<Builder>): uint32 {
    const items = builder.tree.fields.run(builder.fields);
    builder.fields.clear();
    return builder.tree.expressions.add(new ObjectBuild(items, null)).position;
}
export function arrow(builder: mut<Builder>, body: uint32): uint32 {
    const routine = takeRoutine(builder, body);
    return builder.tree.expressions.add(new Arrow(routine, false, false)).position;
}
export function anonymous(builder: mut<Builder>, star: boolean, body: uint32): uint32 {
    const routine = takeRoutine(builder, body);
    return builder.tree.expressions.add(new Anonymous(form(star), routine)).position;
}

// Statements are gathered one by one, because blocks are built from the inside.
export function gatherStatement(builder: mut<Builder>, id: uint32): void {
    builder.statements.append(new Id<Statement>(id));
}

export function evaluate(builder: mut<Builder>, id: uint32): uint32 {
    const row = new Evaluate(expression(id));
    return builder.tree.addStatement(row).position;
}
export function constant(builder: mut<Builder>, name: uint32, id: uint32): uint32 {
    const row = new Constant(binding(name), expression(id));
    return builder.tree.addStatement(row).position;
}
export function variable(builder: mut<Builder>, name: uint32, id: uint32 | null): uint32 {
    const row = new Variable(binding(name), optional(id));
    return builder.tree.addStatement(row).position;
}
export function giveBack(builder: mut<Builder>, id: uint32 | null): uint32 {
    const row = new Return(optional(id));
    return builder.tree.addStatement(row).position;
}
export function raise(builder: mut<Builder>, id: uint32): uint32 {
    const row = new Raise(expression(id));
    return builder.tree.addStatement(row).position;
}
export function branch(builder: mut<Builder>, test: uint32, yes: uint32, no: uint32 | null): uint32 {
    const row = new If(expression(test), block(builder, yes), maybe(builder, no));
    return builder.tree.addStatement(row).position;
}
export function repeat(
    builder: mut<Builder>,
    label: uint32 | null,
    test: uint32 | null,
    step: uint32 | null,
    body: uint32,
): uint32 {
    const row = new Repeat(target(label), optional(test), optional(step), block(builder, body), null);
    return builder.tree.addStatement(row).position;
}
export function doWhile(builder: mut<Builder>, label: uint32 | null, body: uint32, test: uint32): uint32 {
    const row = new DoWhile(target(label), block(builder, body), expression(test));
    return builder.tree.addStatement(row).position;
}
export function leave(builder: mut<Builder>, label: uint32 | null): uint32 {
    const row = new Break(target(label));
    return builder.tree.addStatement(row).position;
}
export function proceed(builder: mut<Builder>, label: uint32 | null): uint32 {
    const row = new Continue(target(label));
    return builder.tree.addStatement(row).position;
}
export function group(builder: mut<Builder>, label: uint32 | null, body: uint32): uint32 {
    const row = new Group(target(label), block(builder, body));
    return builder.tree.addStatement(row).position;
}
export function tail(builder: mut<Builder>, statement: uint32, rest: uint32): uint32 {
    const row = new Tail(new Id<Statement>(statement), new Id<Statement>(rest));
    return builder.tree.addStatement(row).position;
}
export function finalized(builder: mut<Builder>, body: uint32, finalizer: uint32): uint32 {
    const row = new Protect(block(builder, body), new Finalized(block(builder, finalizer)));
    return builder.tree.addStatement(row).position;
}
export function caught(
    builder: mut<Builder>,
    body: uint32,
    name: uint32 | null,
    handler: uint32,
    finalizer: uint32 | null,
): uint32 {
    const caughtName = name === null ? null : binding(name);
    const exit = new Caught(caughtName, block(builder, handler), maybe(builder, finalizer));
    const row = new Protect(block(builder, body), exit);
    return builder.tree.addStatement(row).position;
}

export function importItem(builder: mut<Builder>, specifier: string, name: string, id: uint32): void {
    builder.tree.items.add(new Import(specifier, name, binding(id)));
}
export function exportItem(builder: mut<Builder>, id: uint32, name: string): void {
    builder.tree.items.add(new Export(binding(id), name));
}
export function reexportItem(builder: mut<Builder>, specifier: string, name: string, exported: string): void {
    builder.tree.items.add(new Reexport(specifier, name, exported));
}
export function constantItem(builder: mut<Builder>, name: uint32, id: uint32): void {
    builder.tree.items.add(new ConstantItem(binding(name), expression(id)));
}
export function startItem(builder: mut<Builder>, id: uint32): void {
    builder.tree.items.add(new StartItem(expression(id)));
}
export function functionItem(builder: mut<Builder>, name: uint32, star: boolean, body: uint32): void {
    const routine = takeRoutine(builder, body);
    builder.tree.items.add(new FunctionItem(binding(name), form(star), routine));
}

// The file that starts a program.
class Project {
    files: List<JavaScriptFile>;
    runtime: RuntimeFiles;

    constructor() {
        this.files = createList<JavaScriptFile>();
        this.runtime = new RuntimeFiles();
    }
}

export function start(entry: string, name: string, waits: boolean): Project {
    let made = new Project();
    const file = startModule(entry, name, waits);
    appendRow(made.files, move(file));
    return move(made);
}
export function useRuntime(project: mut<Project>): void {
    project.runtime.use(runtimeExchange.file);
    project.runtime.use(runtimeBounds.file);
    project.runtime.use(machineAllocate.file);
}
export function filePath(project: Project, position: uint32): string {
    return rowAt(project.files, position).path;
}
export function fileText(project: Project, position: uint32): string {
    return rowAt(project.files, position).text;
}
export function runtimeCount(project: Project): uint32 {
    return project.runtime.count();
}
export function runtimeName(project: Project, position: uint32): string {
    return project.runtime.at(position);
}
