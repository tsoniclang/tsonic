// The members that a generic body asks of a type, and their answers. A struct of the program has the member itself. One
// function for each member names every other type that shared lists:
//     static uint Hash<K>(in K key) {
//         if (typeof(K) == typeof(int)) return Numbers.Hash((int)(object)key!);
//         return ((HashItems<K>)default(K)!).Hash(in key);
//     }
import { Id } from "@base/identity/id";
import { type InstanceKey, OverloadKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { Requirements } from "@program/targets/needs/carry";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Supplied, TestAnswer } from "@program/targets/needs/answers";
import { Call, Choice, Constant, Fact, type Need, Operate, type Subject } from "@program/targets/needs/need";
import type { Selection } from "@program/targets/publication/select";
import { OpenOperation } from "@types/builtins/open-numbers";
import { kindUnion, kindVoid, numeric } from "@types/domains/domains";
import { NumericConversion, NumericOperation, type PrimitiveWitness, Relation } from "@types/domains/operators";
import { Scalar } from "@types/domains/value";
import { Types } from "@types/formation/formation";
import { StaticCalculation, TypeId, Variable } from "@types/rows/type-rows";
import { declaredArguments, entered, giveContract, subjectAt } from "../../layout/generic/arguments.js";
import { constraints, memberInterface, numberOf } from "../../layout/generic/bounds.js";
import type { GenericForm, Generics } from "../../layout/generic/classes.js";
import { type Head, type HeadParameter } from "../../layout/generic/heads.js";
import { withSecond, withSignature } from "../../layout/generic/members.js";
import { Routines } from "../../layout/generic/routines.js";
import { answerComputed, answerOwn, type AnswerRow } from "../../layout/generic/rows.js";
import type { Layout } from "../../layout/layout.js";
import { Root, Scopes, Written } from "../../layout/scopes.js";
import { scalarLiteral } from "../../layout/shape.js";
import { Shapes } from "../../layout/size.js";
import {
    argumentNames,
    AskedOf,
    closedItem,
    declaredType,
    itemType,
    memberNames,
    memberTypes,
    structType,
} from "../../layout/typing.js";
import { storedTag } from "../../layout/union.js";
import { Applied } from "../../tree/applied.js";
import { type Expression, Syntax, typedSyntax } from "../../tree/expression.js";
import { distinct } from "../../tree/item.js";
import {
    AskedMember,
    CallAnswer,
    Discarded,
    type MemberAnswer,
    MemberCase,
    MemberHead,
    MemberInput,
    NumberStruct,
    OperationAnswer,
    OwnAnswer,
    TextAnswer,
} from "../../tree/member.js";
import { Routine } from "../../tree/routine.js";
import { Line } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { slotName, Type } from "../../tree/type.js";
import { compared, Comparison, computed, converted, Operands, subjectOf } from "../values/number.js";
import {
    boundHead,
    type BoundMember,
    boundMember,
    MemberScope,
    memberUse,
    operationHead,
    OperationTypes,
    signatureHead,
} from "./member.js";

export function answers(layout: Layout, tree: mut<Tree>): void {
    const generics: borrow<Generics> = layout.shapes.table.generics;
    // By member: its place in the tree.
    let places = new Map<uint32, uint32>();
    for (let i: uint32 = 0; i < generics.asked.members.count(); i += 1) {
        const fact: borrow<Fact> = generics.asked.requirements.need(generics.asked.members.at(i).need).fact;
        if (is<Choice>(fact) && fact.disposal) {
            tree.discarded = discarded(layout);
            continue;
        }
        let row = memberRow(layout, i);
        row.contract = generics.asked.members.bound(i);
        row.asked = generics.asked.members.asked(i);
        row.test = is<Choice>(fact);
        places.set(i, tree.asked.len());
        tree.asked.push(move(row));
    }
    for (let i: uint32 = 0; i < generics.answers.count(); i += 1) {
        const row: borrow<AnswerRow> = generics.answers.at(i);
        const member = row.member;
        if (member === null) {
            tree.numbers.push(numberRow(layout, row));
            continue;
        }
        const at = places.get(member);
        if (at === null) {
            continue;
        }
        if (row.kind === answerOwn) {
            tree.asked[at].contract = true;
            tree.answers.push(ownAnswer(layout, row, member));
        } else if (row.constant === null || row.constant) {
            closedAnswer(layout, row, member, tree.asked[at]);
        }
    }
}

// A result that nobody uses. Its type can be a task for some caller, and that task reports its failure itself.
function discarded(layout: Layout): Discarded {
    const selected: borrow<Selection> = layout.shapes.selected;
    const requirements: borrow<Requirements> = layout.shapes.table.generics.asked.requirements;
    const rows: borrow<List<Supplied>> = requirements.supplied();
    let report: uint32 | null = null;
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row: borrow<Supplied> = rowAt(rows, i);
        const fact: borrow<Fact> = requirements.need(row.need).fact;
        const test: borrow<TestAnswer | null> = row.test;
        const constant = test === null ? null : test.constant;
        if (is<Choice>(fact) && fact.disposal && constant !== null && constant) {
            const method = selected.facts.driver.report;
            if (method === null) {
                throw new Error("Missing report for a background statement");
            }
            report = selected.facts.bodies.instance(method);
        }
    }
    return new Discarded(report, layout.executor);
}

// interface TakeItems<TSelf, K, V> { void Take(ref TSelf self, K key); }
function memberRow(layout: Layout, number: uint32): AskedMember {
    const shapes: borrow<Shapes> = layout.shapes;
    const generics: borrow<Generics> = shapes.table.generics;
    const member = generics.asked.members.at(number);
    const bound = boundMember(layout, member);
    const contract = member.contract;
    const need: borrow<Need> = generics.asked.requirements.need(member.need);
    if (member.types === withSignature) {
        return signatureRow(layout, number, signatureOf(need));
    }
    if (bound === null || contract === null) {
        const pair = member.types === withSecond;
        const types = new OperationTypes(new Type("T"), pair ? new Type("U") : null);
        const head = operationHead(layout, need, types, member.name);
        return new AskedMember(member.name, pair ? ["T", "U"] : ["T"], move(head));
    }
    const outer = generics.heads.of(contract);
    const inner = generics.heads.of(bound.declared.declaration);
    let parameters = namesOf(outer);
    let taken = new Set<string>();
    for (const name of parameters) {
        taken.insert(name);
    }
    for (const name of namesOf(inner)) {
        taken.insert(name);
    }
    const self = distinct("TSelf", taken);
    parameters.insert(0, self);
    let scopes = new Scopes(
        new Root(contract, generics.heads.number(contract), generics.heads.number(bound.declared.declaration), self),
    );
    const place = new MemberScope(number, new Type(self), 0, inner);
    const head = boundHead(layout, scopes, bound, place, member.name);
    let row = new AskedMember(member.name, move(parameters), move(head));
    row.constraints = outer === null ? "" : constraints(shapes, scopes, outer);
    return move(row);
}

// TResult Hash<T1, TResult>(in T1 value)
function signatureRow(layout: Layout, number: uint32, signature: TypeId): AskedMember {
    const types: borrow<Types> = layout.shapes.program.types;
    const name = layout.shapes.table.generics.asked.members.at(number).name;
    const count = types.parameterCount(signature);
    let names: string[] = [];
    for (let i: uint32 = 0; i < count; i += 1) {
        names.push(`T${i + 1}`);
    }
    if (!types.kind(types.resultType(signature)).same(kindVoid)) {
        names.push("TResult");
    }
    let parts: Type[] = [];
    for (const part of names) {
        parts.push(new Type(part));
    }
    return new AskedMember(name, move(names), signatureHead(layout, number, name, count, parts));
}

function signatureOf(need: Need): TypeId {
    const fact: borrow<Fact> = need.fact;
    const open = is<Call>(fact) ? fact.open : null;
    if (!is<OverloadKey>(open)) {
        throw new Error("A function of several types without its signature");
    }
    return open.signature;
}

function namesOf(head: Head | null): string[] {
    if (head === null) {
        return [];
    }
    return head.names();
}

// bool KeepsItems<Wrap<K, R>, K>.Keeps(in Wrap<K, R> self, K key) => self.Keeps(key);
function ownAnswer(layout: Layout, row: AnswerRow, number: uint32): OwnAnswer {
    const shapes: borrow<Shapes> = layout.shapes;
    const generics: borrow<Generics> = shapes.table.generics;
    const member = generics.asked.members.at(number);
    const bound = boundMember(layout, member);
    const asked = row.contract;
    const answer = row.answer;
    if (bound === null || asked === null || !is<Id<InstanceKey>>(answer)) {
        throw new Error("A struct that answers without the member of an interface");
    }
    const form: borrow<GenericForm | null> = generics.form(row.term);
    const inner: borrow<Head | null> = generics.heads.of(bound.declared.declaration);
    const around = form === null ? null : generics.headNumber(form);
    let scopes = new Scopes(new Root(row.owner, around, generics.heads.number(bound.declared.declaration), ""));
    const self = new Written(row.self ?? (form === null ? row.term : form.type), 0);
    const own = form === null ? itemType(shapes, scopes, self) : declaredType(shapes, form);
    const contract = memberInterface(shapes, scopes, number, slotName(own), asked);
    const scope = contractScope(layout, scopes, bound, asked, self);
    const head = boundHead(layout, scopes, bound, new MemberScope(number, own, scope, inner), member.name);
    const call = new CallAnswer(called(layout, row, answer, inner));
    return new OwnAnswer(structType(shapes, row.term).struct(), contract, move(head), move(call));
}

// if (typeof(T) == typeof(int)) return …;
function closedAnswer(layout: Layout, row: AnswerRow, number: uint32, result: mut<AskedMember>): void {
    const shapes: borrow<Shapes> = layout.shapes;
    const generics: borrow<Generics> = shapes.table.generics;
    const member = generics.asked.members.at(number);
    let scopes = new Scopes(new Root(null, null, null, ""));
    const own = closedItem(shapes, row.term);
    let types: string[] = member.types === withSignature ? [] : [slotName(own)];
    for (const name of memberNames(shapes, scopes, new AskedOf(row.need, row.contract), 0)) {
        types.push(name);
    }
    if (types.len() !== result.parameters.len()) {
        throw new Error("An answer without a type for each parameter of its member");
    }
    const bound = boundMember(layout, member);
    let head: MemberHead;
    let answer: MemberAnswer;
    if (member.types === withSignature) {
        const asked = row.contract;
        const chosen = row.answer;
        if (asked === null || !is<Id<InstanceKey>>(chosen)) {
            throw new Error("A function of several types without the one that is chosen");
        }
        const signature = generics.asked.requirements.terms().term(asked);
        const parts = memberTypes(shapes, scopes, new AskedOf(row.need, asked), 0);
        head = signatureHead(layout, number, member.name, shapes.program.types.parameterCount(signature), parts);
        answer = new CallAnswer(called(layout, row, chosen, null));
    } else if (bound === null) {
        const need: borrow<Need> = generics.asked.requirements.need(member.need);
        const second = member.types === withSecond ? row.contract : null;
        const pair = new OperationTypes(own, is<TypeId>(second) ? closedItem(shapes, second) : null);
        head = operationHead(layout, need, pair, member.name);
        answer = operationAnswer(layout, row, need, new Reads(result.head, head));
    } else {
        const asked = row.contract;
        if (asked === null) {
            throw new Error("The answer to a bound without its interface");
        }
        const inner: borrow<Head | null> = generics.heads.of(bound.declared.declaration);
        const scope = contractScope(layout, scopes, bound, asked, new Written(row.term, 0));
        head = boundHead(layout, scopes, bound, new MemberScope(number, own, scope, inner), member.name);
        answer = boundAnswer(layout, row, inner, new Reads(result.head, head));
    }
    let item = new MemberCase(tested(member.types, result), move(types), move(head), move(answer));
    addCase(result, move(item));
}

// The result of a function follows from its inputs, so no test reads it.
function tested(types: uint32, member: AskedMember): string[] {
    let result: string[] = [];
    for (const name of member.parameters) {
        if (types !== withSignature || name !== "TResult") {
            result.push(name);
        }
    }
    return move(result);
}

// Two types of the source can be one type of C#. They have one answer then, or the program has no right one.
function addCase(member: mut<AskedMember>, item: owned<MemberCase>): void {
    for (const old of member.cases) {
        let same = true;
        for (let i: uint32 = 0; same && i < item.parameters.len(); i += 1) {
            same = old.types[i] === item.types[i];
        }
        if (same) {
            const first: borrow<MemberAnswer> = old.answer;
            const second: borrow<MemberAnswer> = item.answer;
            if (is<TextAnswer>(first) && is<TextAnswer>(second) && first.text !== second.text) {
                throw new Error("Two types of the source with one type in C# and two answers");
            }
            if (is<CallAnswer>(first) && is<CallAnswer>(second) && first.applied.body !== second.applied.body) {
                throw new Error("Two types of the source with one type in C# and two functions");
            }
            return;
        }
    }
    member.cases.push(move(item));
}

// How an answer reads an input of the function: left, or (int)(object)left! where the function has T.
class Reads {
    readonly outer: borrow<MemberHead, outer>;
    readonly inner: borrow<MemberHead, inner>;

    constructor(outer: MemberHead, inner: MemberHead) {
        this.outer = outer;
        this.inner = inner;
    }

    at(index: uint32): Syntax {
        const input: borrow<MemberInput> = this.inner.inputs[index];
        const outer: borrow<MemberInput> = this.outer.inputs[index];
        const name = outer.name;
        const wanted = slotName(input.type);
        return slotName(outer.type) === wanted
            ? new Syntax([name], [])
            : typedSyntax("(", wanted, [`)(object)${name}!`], []);
    }

    type(index: uint32): Type {
        return this.inner.inputs[index].type;
    }
}

function boundAnswer(layout: Layout, row: AnswerRow, inner: Head | null, reads: Reads): MemberAnswer {
    const primitive = row.primitive;
    if (primitive !== null) {
        return primitiveAnswer(primitive, reads);
    }
    const answer = row.answer;
    if (!is<Id<InstanceKey>>(answer)) {
        throw new Error("A type that answers for an interface without a function");
    }
    return new CallAnswer(called(layout, row, answer, inner));
}

// (int)(object)self! + (int)(object)other!
function primitiveAnswer(primitive: PrimitiveWitness, reads: Reads): MemberAnswer {
    const own = reads.type(0);
    let routine = new Routine(0, own);
    if (reads.inner.inputs.len() !== 2) {
        throw new Error("An operation that answers a member without two inputs");
    }
    const left = add(routine, reads.at(0), own);
    const right = add(routine, reads.at(1), own);
    if (!is<NumericOperation>(primitive)) {
        const joined = add(routine, new Syntax(["string.Concat(", ", ", ")"], [left, right]), own);
        return new OperationAnswer(move(routine), joined);
    }
    const result = add(routine, computed(own, primitive, new Operands(left, right, false)), own);
    return new OperationAnswer(move(routine), result);
}

// K and V of the interface in the source stand for the types with which this type answers it.
function contractScope(layout: Layout, scopes: mut<Scopes>, bound: BoundMember, asked: Subject, self: Written): uint32 {
    const contract = subjectAt(layout.shapes, scopes, asked, 0);
    let use = memberUse(layout, declaredArguments(layout.shapes, contract), bound.declared.declaration);
    giveContract(layout.shapes, scopes, use, contract);
    return scopes.answer(bound.contract, move(use), self);
}

// Box.Hash<K>: the arguments of the class come from the type that answers, and those of the function itself are the
// parameters of the member.
function called(layout: Layout, row: AnswerRow, answer: Id<InstanceKey>, inner: Head | null): Applied {
    const shapes: borrow<Shapes> = layout.shapes;
    const generics: borrow<Generics> = shapes.table.generics;
    const routines: borrow<Routines> = shapes.table.routines;
    const body = routines.first(answer.position);
    let result = new Applied(body);
    const form: borrow<GenericForm | null> = generics.form(row.term);
    if (form !== null) {
        const head = generics.head(form);
        if (row.kind === answerOwn) {
            result.owner = head.names();
        } else {
            let types: Type[] = [];
            let scopes = new Scopes(null);
            const scope = entered(shapes, scopes, new Written(row.term, 0));
            result.owner = argumentNames(shapes, scopes, head, scope, types);
        }
    }
    const own = generics.routine(routines.root(body));
    if (own !== null) {
        for (const parameter of own.rows) {
            result.own.push(sameParameter(shapes.program, parameter, inner));
        }
    }
    return move(result);
}

// U of the function is the U of the member.
function sameParameter(program: Program, wanted: HeadParameter, inner: Head | null): string {
    const position = parameterOf(program, wanted.subject);
    if (inner !== null && position !== null) {
        for (const row of inner.rows) {
            const at = parameterOf(program, row.subject);
            if (row.form === wanted.form && at !== null && at === position) {
                return row.name;
            }
        }
    }
    throw new Error("A function with a parameter that its interface does not have");
}

function parameterOf(program: Program, subject: Subject): uint32 | null {
    const shape = is<TypeId>(subject) ? program.types.at(subject).shape : null;
    return shape !== null && is<Variable>(shape) ? shape.position : null;
}

function operationAnswer(layout: Layout, row: AnswerRow, need: Need, reads: Reads): MemberAnswer {
    const fact: borrow<Fact> = need.fact;
    if (is<Choice>(fact)) {
        return testAnswer(layout, row, need, reads);
    }
    if (is<Constant>(fact)) {
        return identityAnswer(row.term);
    }
    if (!is<Operate>(fact)) {
        throw new Error("A member without an operation");
    }
    const program: borrow<Program> = layout.shapes.program;
    const form = fact.operation;
    const own = reads.type(0);
    let routine = new Routine(0, own);
    if (is<Relation>(form)) {
        const left = add(routine, reads.at(0), own);
        const right = add(routine, reads.at(1), own);
        const asked = new Comparison(form, subjectOf(program, row.term));
        const result = add(routine, compared(program, row.term, asked, left, right), new Type("bool"));
        return new OperationAnswer(move(routine), result);
    }
    const second = fact.second;
    const domain = numeric(program.types.kind(row.term));
    if (domain === null) {
        throw new Error("An operation on a type that is no number");
    }
    if (fact.destinationFirst && second !== null) {
        return conversionAnswer(layout, second, row.term, reads);
    }
    const contract = row.contract;
    const wanted = is<TypeId>(form) ? (program.types.open(form) && is<TypeId>(contract) ? contract : form) : null;
    if (wanted !== null) {
        return conversionAnswer(layout, row.term, wanted, reads);
    }
    const operation = new OpenOperation(form, need.subject).close(domain, null);
    if (!is<NumericOperation>(operation)) {
        throw new Error("An operation that the type does not have");
    }
    const left = add(routine, reads.at(0), own);
    const other = second === null ? null : add(routine, reads.at(1), reads.type(1));
    const result = add(routine, computed(own, operation, new Operands(left, other, false)), own);
    return new OperationAnswer(move(routine), result);
}

// The conversion between two closed types, as a closed function writes it.
function conversionAnswer(layout: Layout, from: TypeId, to: TypeId, reads: Reads): MemberAnswer {
    const types: borrow<Types> = layout.shapes.program.types;
    const source = numeric(types.kind(from));
    if (source === null) {
        throw new Error("A conversion of a type that is no number");
    }
    const operation = new OpenOperation(to, from).close(source, numeric(types.kind(to)));
    if (!is<NumericConversion>(operation)) {
        throw new Error("A conversion that the type does not have");
    }
    const type = closedItem(layout.shapes, to);
    let routine = new Routine(0, type);
    const value = add(routine, reads.at(0), reads.type(0));
    const result = add(routine, converted(type, operation, value), type);
    return new OperationAnswer(move(routine), result);
}

function add(routine: mut<Routine>, value: owned<Expression>, type: Type): uint32 {
    routine.expressions.push(move(value));
    routine.expressionSites.push(new Line("", 0, 0, true));
    routine.expressionTypes.push(type);
    return routine.expressions.len() - 1;
}

// A closed type passes a test always or never. A union passes it with some of its alternatives.
function testAnswer(layout: Layout, row: AnswerRow, need: Need, reads: Reads): MemberAnswer {
    if (row.constant !== null) {
        return new TextAnswer("true");
    }
    const own = closedItem(layout.shapes, row.term);
    let tags: string[] = [];
    for (const arm of row.passing) {
        tags.push(`${storedTag(layout.shapes, own, row.term, arm)}U`);
    }
    if (tags.len() === 0) {
        throw new Error("A test without an answer");
    }
    const given = layout.shapes.program.types.kind(need.subject).same(kindUnion);
    let routine = new Routine(0, own);
    const value = add(routine, reads.at(0), own);
    const match = ` is ${tags.join(" or ")}`;
    let parts: string[] = given ? ["", match] : ["(", `).Tag${match}`];
    const result = add(routine, new Syntax(move(parts), [value]), new Type("bool"));
    return new OperationAnswer(move(routine), result);
}

// typeid<string>() is the same number in a closed body.
function identityAnswer(term: TypeId): MemberAnswer {
    const literal = scalarLiteral(Scalar.typeKey(term.position));
    if (literal === null) {
        throw new Error("An identity without a number");
    }
    const type = new Type("uint");
    let routine = new Routine(0, type);
    const value = add(routine, move(literal), type);
    return new OperationAnswer(move(routine), value);
}

// struct Number3 : Number<uint> { public uint Value => 3U; }
// struct Number<N1> : Number<uint> where N1 : struct, Number<uint> { public uint Value => default(N1).Value - 1U; }
function numberRow(layout: Layout, row: AnswerRow): NumberStruct {
    const program: borrow<Program> = layout.shapes.program;
    const type = numberOf(program, row.term);
    let routine = new Routine(0, new Type(type));
    let names = new Map<uint32, string>();
    let parameters: string[] = [];
    let bounds = "";
    if (row.kind === answerComputed) {
        for (const variable of numberVariables(program, row.term)) {
            const name = `N${parameters.len() + 1}`;
            names.set(variable.position, name);
            parameters.push(name);
            bounds += ` where ${name} : struct, global::Tsonic.Runtime.Number<${numberOf(program, variable)}>`;
        }
    }
    const value = numberValue(program, routine, row.term, names);
    let result = new NumberStruct(row.name, type, new OperationAnswer(move(routine), value));
    result.parameters = move(parameters);
    result.constraints = bounds;
    return move(result);
}

// The distinct parameters of a term, in the order of their first place. Supplies has the same order.
function numberVariables(program: Program, term: TypeId): TypeId[] {
    let result: TypeId[] = [];
    let seen = new Set<uint32>();
    let todo: TypeId[] = [term];
    while (todo.len() !== 0) {
        const next = todo.pop();
        const shape = next === null ? null : program.types.at(next).shape;
        if (next !== null && shape !== null && is<Variable>(shape) && seen.insert(next.position)) {
            result.push(next);
        }
        if (shape !== null && is<StaticCalculation>(shape)) {
            for (let i = shape.operands.count; i > 0; i -= 1) {
                todo.push(program.types.argument(shape.operands, i - 1));
            }
        }
    }
    return move(result);
}

function numberValue(program: Program, routine: mut<Routine>, term: TypeId, names: Map<uint32, string>): uint32 {
    const type = new Type(numberOf(program, term));
    const shape = program.types.at(term).shape;
    if (is<Variable>(shape)) {
        const name = names.get(term.position);
        if (name === null) {
            throw new Error("A number with a parameter that it does not have");
        }
        return add(routine, new Syntax([`default(${name}).Value`], []), type);
    }
    if (!is<StaticCalculation>(shape)) {
        const value = program.types.staticValue(term);
        const literal = is<string>(value) ? null : scalarLiteral(value);
        if (literal === null) {
            throw new Error("A static number without a value");
        }
        return add(routine, move(literal), type);
    }
    const operation = shape.operation;
    const left = numberValue(program, routine, program.types.argument(shape.operands, 0), names);
    if (is<NumericConversion>(operation)) {
        return add(routine, converted(type, operation, left), type);
    }
    if (!is<NumericOperation>(operation)) {
        throw new Error("A computed number without an operation of numbers");
    }
    const right =
        shape.operands.count === 1
            ? null
            : numberValue(program, routine, program.types.argument(shape.operands, 1), names);
    return add(routine, computed(type, operation, new Operands(left, right, false)), type);
}
