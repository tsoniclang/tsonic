import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { move, type mut, type uint32 } from "tsonic/core";
import { Error } from "tsonic/resources";
import { MojoFile } from "../../src/project/files.js";
import { ExportName, MojoExport } from "../../src/project/manifest.js";
import { Entrance, startModule } from "../../src/project/start.js";
import { printModule } from "../../src/printer/module.js";
import { Binding } from "../../src/tree/binding.js";
import type { Block } from "../../src/tree/block.js";
import { Binary, Choice, Invoke, Reference, Unary, type Expression } from "../../src/tree/expression.js";
import {
    type Intrinsic,
    intrinsicBool,
    intrinsicFloat64,
    intrinsicInt32,
    intrinsicInt64,
    intrinsicString,
    intrinsicUInt32,
} from "../../src/tree/intrinsic.js";
import {
    ConstantItem,
    copyNever,
    FunctionItem,
    Import,
    type Method,
    StructField,
    StructForm,
    StructItem,
} from "../../src/tree/item.js";
import { FloatLiteral, IntegerLiteral, TextLiteral, TruthLiteral } from "../../src/tree/literal.js";
import {
    type BinaryOperator,
    type UnaryOperator,
    operatorAdd,
    operatorAnd,
    operatorBitAnd,
    operatorBitOr,
    operatorBitXor,
    operatorComplement,
    operatorDivide,
    operatorEqual,
    operatorFloorDivide,
    operatorGreater,
    operatorGreaterEqual,
    operatorLess,
    operatorLessEqual,
    operatorModulo,
    operatorMultiply,
    operatorNegate,
    operatorNot,
    operatorNotEqual,
    operatorOr,
    operatorShiftLeft,
    operatorShiftRight,
    operatorSubtract,
} from "../../src/tree/operator.js";
import { Routine } from "../../src/tree/routine.js";
import { Rows } from "../../src/tree/rows.js";
import type { Run } from "../../src/tree/run.js";
import {
    Assign,
    Capturing,
    Evaluate,
    If,
    jumpBreak,
    jumpContinue,
    Handler,
    Protect,
    Raise,
    Return,
    Variable,
    While,
    type Statement,
} from "../../src/tree/statement.js";
import { Tree } from "../../src/tree/tree.js";
import {
    MethodType,
    Parameter,
    SignatureInput,
    type Convention,
    conventionChange,
    conventionOwn,
    conventionRead,
    Outcome,
    Type,
} from "../../src/tree/type.js";

// Builds a tree from plain numbers and texts, so that the tests can generate any tree.
// A list is gathered first and taken by the next row that needs it.
export class Builder {
    tree: Tree;
    values: IdList<Expression>;
    parameters: IdList<Parameter>;
    statements: IdList<Statement>;
    fields: IdList<StructField>;
    blocks: Rows<Block>;

    constructor() {
        this.tree = new Tree();
        this.values = new IdList<Expression>();
        this.parameters = new IdList<Parameter>();
        this.statements = new IdList<Statement>();
        this.fields = new IdList<StructField>();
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
function block(builder: Builder, position: uint32): Block {
    return builder.blocks.at(new Id<Block>(position));
}
function maybe(builder: Builder, position: uint32 | null): Block | null {
    return position === null ? null : block(builder, position);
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
    if (text === "//") {
        return operatorFloorDivide;
    }
    if (text === "%") {
        return operatorModulo;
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
    if (text === "==") {
        return operatorEqual;
    }
    if (text === "!=") {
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
    if (text === "and") {
        return operatorAnd;
    }
    if (text === "or") {
        return operatorOr;
    }
    throw new Error("Unknown operator");
}

function unaryOperator(text: string): UnaryOperator {
    if (text === "-") {
        return operatorNegate;
    }
    if (text === "not") {
        return operatorNot;
    }
    if (text === "~") {
        return operatorComplement;
    }
    throw new Error("Unknown operator");
}

function intrinsicOf(name: string): Intrinsic {
    if (name === "Int32") {
        return intrinsicInt32;
    }
    if (name === "Int64") {
        return intrinsicInt64;
    }
    if (name === "UInt32") {
        return intrinsicUInt32;
    }
    if (name === "Float64") {
        return intrinsicFloat64;
    }
    if (name === "Bool") {
        return intrinsicBool;
    }
    if (name === "String") {
        return intrinsicString;
    }
    throw new Error("Unknown name of Mojo");
}

function typeOf(builder: mut<Builder>, name: string): Id<Type> {
    const inputs = builder.tree.types.run(new IdList<Type>());
    return builder.tree.types.add(new Type(intrinsicOf(name), inputs));
}

function typeFromBinding(builder: mut<Builder>, id: uint32): Id<Type> {
    const inputs = builder.tree.types.run(new IdList<Type>());
    return builder.tree.types.add(new Type(binding(id), inputs));
}

function conventionOf(name: string): Convention {
    if (name === "") {
        return conventionRead;
    }
    return name === "mut" ? conventionChange : conventionOwn;
}

export function createBuilder(): Builder {
    return new Builder();
}
export function print(builder: Builder): string {
    return printModule(builder.tree);
}

export function gatherValue(builder: mut<Builder>, id: uint32): void {
    builder.values.append(expression(id));
}
export function gatherParameter(builder: mut<Builder>, convention: string, id: uint32, type: string): void {
    const row = new Parameter(conventionOf(convention), binding(id), typeOf(builder, type));
    builder.parameters.append(builder.tree.parameters.add(row));
}
export function gatherStatement(builder: mut<Builder>, id: uint32): void {
    builder.statements.append(new Id<Statement>(id));
}

export function takeBlock(builder: mut<Builder>): uint32 {
    const made = builder.tree.block(builder.statements);
    builder.statements.clear();
    return builder.blocks.add(made).position;
}

export function nameBinding(builder: mut<Builder>, wanted: string | null): uint32 {
    return builder.tree.bindings.add(new Binding(wanted)).position;
}
export function reference(builder: mut<Builder>, id: uint32): uint32 {
    return builder.tree.expressions.add(new Reference(binding(id))).position;
}
export function intrinsic(builder: mut<Builder>, name: string): uint32 {
    return builder.tree.expressions.add(intrinsicOf(name)).position;
}
export function text(builder: mut<Builder>, content: string): uint32 {
    return builder.tree.expressions.add(new TextLiteral(content)).position;
}
export function truth(builder: mut<Builder>, content: boolean): uint32 {
    return builder.tree.expressions.add(new TruthLiteral(content)).position;
}
export function integer(builder: mut<Builder>, high: uint32, low: uint32, signed: boolean): uint32 {
    return builder.tree.expressions.add(new IntegerLiteral(high, low, signed)).position;
}
export function float(builder: mut<Builder>, high: uint32, low: uint32, single: boolean): uint32 {
    return builder.tree.expressions.add(new FloatLiteral(high, low, single)).position;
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
function takeValues(builder: mut<Builder>): Run<Expression> {
    const run = builder.tree.expressions.run(builder.values);
    builder.values.clear();
    return run;
}
export function invoke(builder: mut<Builder>, callee: uint32): uint32 {
    const items = takeValues(builder);
    return builder.tree.expressions.add(new Invoke(expression(callee), items, false)).position;
}

function add(builder: mut<Builder>, row: Statement): uint32 {
    return builder.tree.addStatement(row).position;
}
export function evaluate(builder: mut<Builder>, id: uint32, used: boolean): uint32 {
    return add(builder, new Evaluate(expression(id), used));
}
export function variable(builder: mut<Builder>, name: uint32, type: string, id: uint32 | null): uint32 {
    const row = new Variable(binding(name), typeOf(builder, type), optional(id));
    return add(builder, row);
}
export function assign(builder: mut<Builder>, to: uint32, from: uint32): uint32 {
    return add(builder, new Assign(expression(to), expression(from)));
}
export function giveBack(builder: mut<Builder>, id: uint32 | null): uint32 {
    return add(builder, new Return(optional(id)));
}
export function raise(builder: mut<Builder>, id: uint32): uint32 {
    return add(builder, new Raise(expression(id)));
}
export function branch(builder: mut<Builder>, test: uint32, yes: uint32, no: uint32 | null): uint32 {
    const row = new If(expression(test), block(builder, yes), maybe(builder, no));
    return add(builder, row);
}
export function repeat(builder: mut<Builder>, test: uint32 | null, body: uint32): uint32 {
    const row = new While(optional(test), block(builder, body));
    return add(builder, row);
}
export function jump(builder: mut<Builder>, out: boolean): uint32 {
    return add(builder, out ? jumpBreak : jumpContinue);
}
export function protect(builder: mut<Builder>, body: uint32, error: uint32, handler: uint32): uint32 {
    const row = new Protect(block(builder, body), new Handler(binding(error), block(builder, handler)), null);
    return add(builder, row);
}

export function importItem(builder: mut<Builder>, module: string, name: string, id: uint32): void {
    builder.tree.items.add(new Import(module, name, binding(id)));
}
export function constantItem(builder: mut<Builder>, name: uint32, type: string, id: uint32): void {
    const row = new ConstantItem(binding(name), typeOf(builder, type), expression(id));
    builder.tree.items.add(row);
}
export function namedField(builder: mut<Builder>, name: string, type: uint32): void {
    const row = new StructField(name, typeFromBinding(builder, type));
    builder.fields.append(builder.tree.fields.add(row));
}
export function primitiveField(builder: mut<Builder>, name: string, type: string): void {
    const row = new StructField(name, typeOf(builder, type));
    builder.fields.append(builder.tree.fields.add(row));
}
export function structItem(builder: mut<Builder>, name: uint32): void {
    const run = builder.tree.fields.run(builder.fields);
    builder.fields.clear();
    const methods = builder.tree.methods.run(new IdList<Method>());
    builder.tree.items.add(
        new StructItem(binding(name), new StructForm(false, false, copyNever, null, null), run, methods, null),
    );
}
// The error is a binding, because every error of the output is a type of the runtime.
export function functionItem(
    builder: mut<Builder>,
    name: uint32,
    result: string | null,
    error: uint32 | null,
    body: uint32,
): void {
    const run = builder.tree.parameters.run(builder.parameters);
    builder.parameters.clear();
    const given: Id<Type> | null = result === null ? null : typeOf(builder, result);
    let failure: Id<Type> | null = null;
    if (error !== null) {
        const none = builder.tree.types.run(new IdList<Type>());
        failure = builder.tree.types.add(new Type(binding(error), none));
    }
    const routine = new Routine(run, new Outcome(given, failure), block(builder, body), false, null);
    builder.tree.items.add(new FunctionItem(binding(name), routine));
}

// The module that starts a program, with the runtime files that it needs.
class Start {
    readonly file: MojoFile;

    constructor(module: string, name: string, fails: boolean) {
        const main = new MojoExport(new ExportName("main", "main"), module, name, fails, false);
        this.file = startModule(new Entrance(main, false, false, "main.ts:1:1"));
    }
}

export function start(module: string, name: string, fails: boolean): Start {
    const made = new Start(module, name, fails);
    return move(made);
}
export function startPath(made: Start): string {
    return made.file.path;
}
export function startText(made: Start): string {
    return made.file.text;
}

// A producer constrained by a callable and a nested consumer in its caller.
export function producer(builder: mut<Builder>, name: uint32, visit: uint32, value: uint32, body: uint32): void {
    const number = typeOf(builder, "Int32");
    const result = new Outcome(typeOf(builder, "Bool"), null);
    const generic = builder.tree.bindings.add(new Binding("Action"));
    const item = new Parameter(conventionOwn, binding(value), number);
    let tail = new IdList<Parameter>();
    tail.append(builder.tree.parameters.add(item));
    const bound = new MethodType(
        new SignatureInput(conventionChange, number),
        builder.tree.parameters.run(tail),
        result,
        false,
    );
    const none = builder.tree.types.run(new IdList<Type>());
    const constraint = builder.tree.types.add(new Type(bound, none));
    const callback = typeFromBinding(builder, generic.position);
    builder.parameters.append(builder.tree.parameters.add(new Parameter(conventionRead, binding(visit), callback)));
    const run = builder.tree.parameters.run(builder.parameters);
    builder.parameters.clear();
    let routine = new Routine(run, result, block(builder, body), false, null);
    routine.generic = new Parameter(conventionRead, generic, constraint);
    builder.tree.items.add(new FunctionItem(binding(name), routine));
}

export function visitor(builder: mut<Builder>, name: uint32, input: uint32, body: uint32): uint32 {
    const run = builder.tree.parameters.run(builder.parameters);
    builder.parameters.clear();
    let reads = new IdList<Binding>();
    reads.append(binding(input));
    const result = new Outcome(typeOf(builder, "Bool"), null);
    const routine = new Routine(run, result, block(builder, body), false, null);
    const captures = builder.tree.bindings.run(reads);
    return add(builder, new Capturing(binding(name), routine, captures));
}
