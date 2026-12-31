import { move, type owned } from "@platform/core";
import { loanForm, loanView, loanWide } from "../../layout/loan.js";
import { absence } from "../../layout/union.js";
import {
    runtimeLoanarm,
    runtimeLoanwide,
    runtimeReadview,
    runtimeUnionarm,
    runtimeArmloan,
    runtimeDroparm,
    runtimeFailure,
    runtimePartsof,
    runtimePutarm,
    runtimePutbits,
    runtimeUnpackarm,
    runtimeUnionLoan,
    runtimeUnionParts,
    runtimeUnionwords,
    runtimeWidearm,
    runtimeWideLoan,
    runtimeWordsin,
} from "../../runtime/catalog.js";
import { applied, runtimeCall, runtimeCall2, applied2 } from "../adapters/apply.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, type mut, type uint32 } from "@platform/core";
import { readPassing, type TypeId } from "@types/rows/type-rows";
import { plainType } from "../../layout/shape.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { receiver } from "../../tree/expression.js";
import {
    intrinsicAny,
    intrinsicArray,
    intrinsicRead,
    intrinsicSelf,
    intrinsicUInt32,
    intrinsicUInt64,
} from "../../tree/intrinsic.js";
import { copyNever, copySilent, copyWritten, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { operatorEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Assign, Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import {
    Parameter,
    ComputedName,
    conventionEnd,
    conventionMake,
    conventionNamed,
    conventionRead,
    Outcome,
    Type,
} from "../../tree/type.js";
import { writeFieldChoice } from "./fields.js";
import { choiceType, nativeChoice } from "../values/choice.js";
import { lentValue, noArm } from "../values/arm.js";
import { ending, structForm } from "../releases/ending.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke1,
    invoke2,
    load,
    member,
    method0,
    reference,
    typeValue,
    text,
    shown,
} from "../frame/expression.js";
import { heldAs, holding } from "../frame/held.js";
import type { Link } from "../frame/link.js";
import { armType, loanType, loopParameter, valueType } from "./typing.js";
import { damaged } from "../adapters/runtime.js";

function own(link: mut<Link>, name: string): ExpressionId {
    const self = link.tree.addExpression(receiver);
    return member(link.tree, self, name);
}

// unionwords[A, B]()
function wordCount(link: mut<Link>, type: TypeId, device: boolean): Id<Type> {
    let arms = new IdList<Type>();
    for (let position: uint32 = 0; position < link.program.types.memberCount(type); position += 1) {
        const arm = link.program.types.member(type, position);
        if (absence(link.program, arm)) {
            continue;
        }
        const mapped = device ? link.gpu.forms.lookup(arm.position, 0) : null;
        arms.append(mapped === null ? armType(link, arm) : new Id<Type>(mapped));
    }
    const callee = link.runtime(runtimeUnionwords);
    const run = link.tree.types.run(arms);
    return link.tree.types.add(new Type(new ComputedName(callee), run));
}

function routine(link: mut<Link>, inputs: IdList<Parameter>, outcome: Outcome, statements: IdList<Statement>): Routine {
    const parameters = link.tree.parameters.run(inputs);
    const body = link.tree.block(statements);
    return new Routine(parameters, outcome, body, false, null);
}

function add(link: mut<Link>, statements: mut<IdList<Statement>>, statement: owned<Statement>): void {
    statements.append(link.tree.addStatement(move(statement)));
}

// def __init__(out self, parts: UnionParts[_])
function making(link: mut<Link>, count: Id<Type>): Method {
    const parts = link.tree.bindings.add(new Binding("parts"));
    const any = link.plain(intrinsicAny);
    const name = link.runtime(runtimeUnionParts);
    const form = link.typeOf1(name, any);
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionRead, parts, form)));
    let statements = new IdList<Statement>();
    const words = own(link, "words");
    const given = reference(link.tree, parts);
    const value = applied(link, runtimeWordsin, count, given);
    add(link, statements, new Assign(words, value));
    const tag = own(link, "tag");
    const other = member(link.tree, given, "tag");
    add(link, statements, new Assign(tag, other));
    const written = routine(link, inputs, new Outcome(null, null), statements);
    return new Method("__init__", conventionMake, null, written);
}

// def open(deinit self) -> UnionParts[…]
function opening(link: mut<Link>, count: Id<Type>): Method {
    const words = own(link, "words");
    const tag = own(link, "tag");
    const value = runtimeCall2(link, runtimePartsof, words, tag);
    let statements = new IdList<Statement>();
    add(link, statements, new Return(value));
    const name = link.runtime(runtimeUnionParts);
    const result = link.typeOf1(name, count);
    const written = routine(link, new IdList<Parameter>(), new Outcome(result, null), statements);
    return new Method("open", conventionEnd, null, written);
}

// The arm in the words of this union or of another one.
function stored(link: mut<Link>, arm: TypeId, words: ExpressionId): ExpressionId {
    const inside = armType(link, arm);
    return applied(link, runtimeUnionarm, inside, words);
}

// Add an arm in front of the remaining alternatives. The printer writes a single if … elif chain.
export function armBranch(link: mut<Link>, code: uint32, tag: ExpressionId, yes: Block, tail: If | null): If {
    let rest: Block | null = null;
    if (tail !== null) {
        let rows = new IdList<Statement>();
        add(link, rows, tail);
        rest = link.tree.block(rows);
    }
    const number = integer(link.tree, code);
    const test = binary(link.tree, operatorEqual, tag, number);
    return new If(test, yes, rest);
}

function onlyFor(link: mut<Link>, code: uint32, tag: ExpressionId, statement: Statement, tail: If | null): If {
    let inside = new IdList<Statement>();
    add(link, inside, statement);
    const yes = link.tree.block(inside);
    return armBranch(link, code, tag, yes, tail);
}

// def lent(self) -> UnionLoan[Read]: the loan of the arm that is there.
function lending(link: mut<Link>, type: TypeId): Method {
    const wide = loanForm(link.program, type, false).same(loanWide);
    let statements = new IdList<Statement>();
    let chain: If | null = null;
    for (let position = link.program.types.memberCount(type); position > 0; position -= 1) {
        const arm = link.program.types.member(type, position - 1);
        if (absence(link.program, arm)) {
            continue;
        }
        const words = own(link, "words");
        let place = stored(link, arm, words);
        if (link.layout.boxes.has(arm)) {
            place = shown(link.tree, place, "at");
        }
        const form = loanForm(link.program, arm, false);
        const lent = form.same(loanView)
            ? runtimeCall(link, runtimeReadview, place)
            : lentValue(link, arm, form, place);
        const held = heldAs(link, arm, readPassing);
        const loan = holding(link, lent, held);
        const tag = own(link, "tag");
        const inside = loanType(link, arm, false);
        const value = applied2(link, wide ? runtimeWidearm : runtimeArmloan, inside, loan, tag);
        const test = own(link, "tag");
        const code = link.names.families.tag(link.program, type, arm);
        chain = onlyFor(link, code, test, new Return(value), chain);
    }
    if (chain !== null) {
        add(link, statements, chain);
    }
    const from = link.plain(intrinsicRead);
    const name = link.runtime(wide ? runtimeWideLoan : runtimeUnionLoan);
    const result = link.typeOf1(name, from);
    // Absence.
    const callee = typeValue(link.tree, result);
    const zero = integer(link.tree, 0);
    const none = wide ? invoke1(link.tree, callee, zero) : invoke2(link.tree, callee, zero, zero);
    add(link, statements, new Return(none));
    const written = routine(link, new IdList<Parameter>(), new Outcome(result, null), statements);
    return new Method("lent", conventionRead, null, written);
}

// def __init__(out self, *, copy: Self): the bits, then a copy of an arm that is more than its bits.
function copying(link: mut<Link>, type: TypeId, device: boolean): Method {
    let statements = new IdList<Statement>();
    const given = link.tree.bindings.add(new Binding("copy"));
    const other = reference(link.tree, given);
    const words = own(link, "words");
    const from = member(link.tree, other, "words");
    const bits = method0(link.tree, from, "copy");
    add(link, statements, new Assign(words, bits));
    const tag = own(link, "tag");
    const number = member(link.tree, other, "tag");
    add(link, statements, new Assign(tag, number));
    let chain: If | null = null;
    for (let position = link.program.types.memberCount(type); !device && position > 0; position -= 1) {
        const arm = link.program.types.member(type, position - 1);
        if (link.layout.bitsOnly(arm) || plainType(link.program, arm) || !link.program.implicit(arm)) {
            continue;
        }
        if (link.layout.boxes.has(arm)) {
            throw new Error("A class cannot be copied, so no arm in a box can");
        }
        const place = stored(link, arm, from);
        const value = method0(link.tree, place, "copy");
        const store = runtimeCall2(link, runtimePutarm, words, value);
        const code = link.names.families.tag(link.program, type, arm);
        chain = onlyFor(link, code, number, new Evaluate(store, true), chain);
    }
    if (chain !== null) {
        add(link, statements, chain);
    }
    const itself = link.plain(intrinsicSelf);
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionNamed, given, itself)));
    const written = routine(link, inputs, new Outcome(null, null), statements);
    return new Method("__init__", conventionMake, null, written);
}

// def __init__(out self, loan: UnionLoan[Read]): a copy of the arm that is lent.
function copyingLoan(link: mut<Link>, type: TypeId): Method {
    const wide = loanForm(link.program, type, false).same(loanWide);
    const given = link.tree.bindings.add(new Binding("loan"));
    const loan = reference(link.tree, given);
    const from = link.plain(intrinsicRead);
    const name = link.runtime(wide ? runtimeWideLoan : runtimeUnionLoan);
    const form = link.typeOf1(name, from);
    const count = wordCount(link, type, false);
    const none = noArm(link);
    const empty = applied(link, runtimeWordsin, count, none);
    const words = own(link, "words");
    const tag = own(link, "tag");
    const number = member(link.tree, loan, "tag");
    let statements = new IdList<Statement>();
    add(link, statements, new Assign(words, empty));
    add(link, statements, new Assign(tag, number));
    let chain: If | null = null;
    for (let position = link.program.types.memberCount(type); position > 0; position -= 1) {
        const arm = link.program.types.member(type, position - 1);
        if (absence(link.program, arm) || !link.program.implicit(arm)) {
            continue;
        }
        const inside = loanType(link, arm, false);
        const held = applied(link, wide ? runtimeLoanwide : runtimeLoanarm, inside, loan);
        const pointer = !loanForm(link.program, arm, false).whole;
        const code = link.names.families.tag(link.program, type, arm);
        if (pointer && link.layout.bitsOnly(arm)) {
            const transfer = runtimeCall2(link, runtimePutbits, words, held);
            chain = onlyFor(link, code, number, new Evaluate(transfer, true), chain);
            continue;
        }
        const place = pointer ? load(link.tree, held, false) : held;
        const value = plainType(link.program, arm) ? place : method0(link.tree, place, "copy");
        const store = runtimeCall2(link, runtimePutarm, words, value);
        chain = onlyFor(link, code, number, new Evaluate(store, true), chain);
    }
    if (chain !== null) {
        add(link, statements, chain);
    }
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionRead, given, form)));
    const written = routine(link, inputs, new Outcome(null, null), statements);
    return new Method("__init__", conventionMake, null, written);
}

// def release(deinit self) or def __deinit__(deinit self): the end of the arm that is there.
// def leave(deinit self): the plan has ended every arm that needs it, and another arm ends here.
function endingArm(link: mut<Link>, type: TypeId, name: string): Method {
    let inputs = new IdList<Parameter>();
    const planned = name === "release";
    const loop = planned && link.layout.releaseLooped(type) ? loopParameter(link, inputs) : null;
    let statements = new IdList<Statement>();
    let chain: If | null = null;
    for (let position = link.program.types.memberCount(type); position > 0; position -= 1) {
        const arm = link.program.types.member(type, position - 1);
        if (link.layout.bitsOnly(arm)) {
            continue;
        }
        const words = own(link, "words");
        let end: Statement = new Evaluate(words, false);
        if (name === "leave" && link.layout.releasing.requiresPlan(arm)) {
            const reason = text(link.tree, "a defect of the compiler: a value that is not released");
            const failure = damaged(link, reason);
            end = new Evaluate(failure, true);
        } else if (link.layout.releasing.has(arm)) {
            const inside = armType(link, arm);
            const value = applied(link, runtimeUnpackarm, inside, words);
            end = ending(link, arm, value, loop);
        } else {
            const inside = armType(link, arm);
            const drop = applied(link, runtimeDroparm, inside, words);
            end = new Evaluate(drop, true);
        }
        const tag = own(link, "tag");
        const code = link.names.families.tag(link.program, type, arm);
        chain = onlyFor(link, code, tag, end, chain);
    }
    if (chain !== null) {
        add(link, statements, chain);
    }
    const error = planned && link.layout.releasing.throws(type) ? link.runtimeType(runtimeFailure) : null;
    const written = routine(link, inputs, new Outcome(null, error), statements);
    return new Method(name, conventionEnd, null, written);
}

// The struct of a union with a tag: the words of the largest arm, and which arm is there.
export function writeUnion(link: mut<Link>, type: TypeId): void {
    const binding = link.struct(type);
    const read = link.names.structs.at(type).readName;
    if (read !== null) {
        return writeFieldChoice(link, type, binding, read);
    }
    if (!nativeChoice(link, type)) {
        return variant(link, type, binding, false);
    }
    const payload = choiceType(link, type, false);
    oneField(link, binding, "payload", payload);
}

export function writeScalarArm(link: mut<Link>, type: TypeId): void {
    const binding = link.struct(type);
    const field = valueType(link, type);
    oneField(link, binding, "value", field);
}

function oneField(link: mut<Link>, binding: Id<Binding>, name: string, field: Id<Type>): void {
    let fields = new IdList<StructField>();
    fields.append(link.tree.fields.add(new StructField(name, field)));
    const all = link.tree.fields.run(fields);
    const methods = link.tree.methods.run(new IdList<Method>());
    const form = new StructForm(false, false, copySilent, null, null);
    link.item(new StructItem(binding, form, all, methods, null));
}

export function deviceUnion(link: mut<Link>, type: TypeId): Id<Type> {
    const binding = link.tree.bindings.add(new Binding("DeviceUnion"));
    variant(link, type, binding, true);
    return link.plain(binding);
}

function variant(link: mut<Link>, type: TypeId, binding: Id<Binding>, device: boolean): void {
    const bits = device || link.layout.bitsOnly(type);
    const copies = link.program.implicit(type);
    const form = device
        ? new StructForm(false, false, copySilent, null, null)
        : structForm(link, type, copies ? copyWritten : copyNever);
    const count = wordCount(link, type, device);
    const word = link.plain(intrinsicUInt64);
    let fields = new IdList<StructField>();
    const words = link.typeOf2(intrinsicArray, word, count);
    fields.append(link.tree.fields.add(new StructField("words", words)));
    const tag = link.plain(intrinsicUInt32);
    fields.append(link.tree.fields.add(new StructField("tag", tag)));
    let methods = new IdList<Method>();
    const make = making(link, count);
    methods.append(link.tree.methods.add(make));
    // The words are Copyable but never ImplicitlyCopyable. Mojo needs the two assignments for the device convention.
    if (device || (!bits && copies)) {
        const copy = copying(link, type, device);
        methods.append(link.tree.methods.add(copy));
    }
    if (!device) {
        const copy = copyingLoan(link, type);
        methods.append(link.tree.methods.add(copy));
    }
    const open = opening(link, count);
    methods.append(link.tree.methods.add(open));
    if (!device) {
        const lent = lending(link, type);
        methods.append(link.tree.methods.add(lent));
    }
    const planned = link.layout.releasing.requiresPlan(type);
    if (!bits && (!planned || link.layout.demand.release(type)) && link.layout.steps.at(type) === null) {
        const end = endingArm(link, type, planned ? "release" : "__deinit__");
        methods.append(link.tree.methods.add(end));
    }
    if (planned && !device) {
        const leave = endingArm(link, type, "leave");
        methods.append(link.tree.methods.add(leave));
    }
    const all = link.tree.fields.run(fields);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, all, functions, null));
}
