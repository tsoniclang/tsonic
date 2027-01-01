import { move, type owned } from "@platform/core";
import { absence } from "../../layout/union.js";
import { runtimePartsof, runtimeUnionParts, runtimeUnionwords, runtimeWordsin } from "../../runtime/catalog.js";
import { applied, runtimeCall2 } from "../adapters/apply.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, type mut, type uint32 } from "@platform/core";
import { type TypeId } from "@types/rows/type-rows";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { receiver } from "../../tree/expression.js";
import { intrinsicAny, intrinsicArray, intrinsicSelf, intrinsicUInt32, intrinsicUInt64 } from "../../tree/intrinsic.js";
import { copySilent, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { operatorEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Assign, If, Return, type Statement } from "../../tree/statement.js";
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
import { binary, type ExpressionId, integer, member, method0, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { armType, valueType } from "./typing.js";

function own(link: mut<Link>, name: string): ExpressionId {
    const self = link.tree.addExpression(receiver);
    return member(link.tree, self, name);
}

// unionwords[A, B]()
function wordCount(link: mut<Link>, type: TypeId): Id<Type> {
    let arms = new IdList<Type>();
    for (let position: uint32 = 0; position < link.program.types.memberCount(type); position += 1) {
        const arm = link.program.types.member(type, position);
        if (absence(link.program, arm)) {
            continue;
        }
        const mapped = link.gpu.forms.lookup(arm.position, 0);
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

// def __init__(out self, *, copy: Self): the bits. Every arm on a device is only its bits.
function copying(link: mut<Link>): Method {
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
    const itself = link.plain(intrinsicSelf);
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionNamed, given, itself)));
    const written = routine(link, inputs, new Outcome(null, null), statements);
    return new Method("__init__", conventionMake, null, written);
}

// The struct of a union on the host: typed fields with a read companion, or one native Variant.
export function writeUnion(link: mut<Link>, type: TypeId): void {
    const binding = link.struct(type);
    const read = link.names.structs.at(type).readName;
    if (read !== null) {
        return writeFieldChoice(link, type, binding, read);
    }
    if (!nativeChoice(link, type)) {
        throw new Error("A tagged union needs its read companion");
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

// A union on a device: the words of the largest arm, and which arm is there.
export function deviceUnion(link: mut<Link>, type: TypeId): Id<Type> {
    const binding = link.tree.bindings.add(new Binding("DeviceUnion"));
    const count = wordCount(link, type);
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
    const copy = copying(link);
    methods.append(link.tree.methods.add(copy));
    const open = opening(link, count);
    methods.append(link.tree.methods.add(open));
    const all = link.tree.fields.run(fields);
    const functions = link.tree.methods.run(methods);
    const form = new StructForm(false, false, copySilent, null, null);
    link.item(new StructItem(binding, form, all, functions, null));
    return link.plain(binding);
}
