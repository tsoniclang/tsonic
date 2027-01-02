// The interface of each member that a type answers, and the struct of each answer.
//     struct HashRow : HashItems<Row> { public uint Hash(in Row self) => self.Hash(); }
//     struct AddInt : AddItems<int> { public int Add(in int left, in int right) => left + right; }
// Shared lists the answers. A struct only calls the written function, or it has the operation or the answer of a test.
import type { Selection } from "@program/targets/publication/select";
import { Id } from "@base/identity/id";
import { type InstanceKey, OverloadKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { Call, Choice, Fact, Need, Operate, type Subject } from "@program/targets/needs/need";
import { optionalPayload } from "@program/types/type-contents";
import { OpenOperation } from "@types/builtins/open-numbers";
import { kindVoid, numeric } from "@types/domains/domains";
import {
    NumericConversion,
    NumericOperation,
    type PrimitiveWitness,
    Relation,
    relationEqual,
    relationNotEqual,
} from "@types/domains/operators";
import { Scalar } from "@types/domains/value";
import { Types } from "@types/formation/formation";
import { StaticCalculation, TypeId, Variable } from "@types/rows/type-rows";
import { declaredArguments, entered, giveContract, subjectAt } from "../../layout/generic/arguments.js";
import { constraints, memberArguments, memberInterface, numberOf } from "../../layout/generic/bounds.js";
import type { GenericForm, Generics } from "../../layout/generic/classes.js";
import { type Head, type HeadParameter, headType } from "../../layout/generic/heads.js";
import { withSecond, withSignature } from "../../layout/generic/members.js";
import {
    type Policies,
    policyClass,
    policyExcluded,
    policyNumber,
    policyOptional,
    type PolicyStruct,
} from "../../layout/generic/policies.js";
import { Routines } from "../../layout/generic/routines.js";
import type { Layout } from "../../layout/layout.js";
import { Root, Scopes, Written } from "../../layout/scopes.js";
import { scalarLiteral } from "../../layout/shape.js";
import { Shapes } from "../../layout/size.js";
import { slotName } from "../../layout/spelling.js";
import {
    argumentNames,
    AskedOf,
    closedItem,
    declaredType,
    itemType,
    memberTypes,
    structType,
} from "../../layout/typing.js";
import { storedTag, tagged } from "../../layout/union.js";
import { Applied } from "../../tree/applied.js";
import { type Expression, type Literal, Syntax } from "../../tree/expression.js";
import { distinct } from "../../tree/item.js";
import {
    CallAnswer,
    DisposalAnswer,
    ObjectCase,
    OperationAnswer,
    type PolicyAnswer,
    PolicyHead,
    PolicyInterface,
    PolicyPlace,
    PolicyRow,
    TextAnswer,
} from "../../tree/policy.js";
import { Routine } from "../../tree/routine.js";
import { Line } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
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

const noCall: string = 'throw new global::System.InvalidOperationException("No call for this type")';

export function policies(layout: Layout, tree: mut<Tree>): void {
    const generics: borrow<Generics> = layout.shapes.table.generics;
    for (let i: uint32 = 0; i < generics.asked.members.count(); i += 1) {
        let row = memberRow(layout, i);
        objectCases(layout, i, row);
        tree.interfaces.push(move(row));
    }
    for (let i: uint32 = 0; i < generics.policies.count(); i += 1) {
        const row: borrow<PolicyStruct> = generics.policies.at(i);
        let answer = row.member === null ? numberRow(layout, row) : answerRow(layout, row, row.member);
        if (row.native) {
            answer.home = structType(layout.shapes, row.term).struct();
        }
        tree.answers.push(move(answer));
    }
}

// The types for which MultiplyOf<R>.Default has an object.
function objectCases(layout: Layout, member: uint32, result: mut<PolicyInterface>): void {
    const shapes: borrow<Shapes> = layout.shapes;
    const policies: borrow<Policies> = shapes.table.generics.policies;
    for (let i: uint32 = 0; i < policies.count(); i += 1) {
        const row: borrow<PolicyStruct> = policies.at(i);
        if (!row.oneObject || row.member === null || row.member !== member) {
            continue;
        }
        let scopes = new Scopes(null);
        const own = slotName(closedItem(shapes, row.term));
        const parameters = memberArguments(shapes, scopes, member, own, row.contract);
        result.objects.push(new ObjectCase(own, parameters, row.name));
    }
}

// interface TakeItems<TSelf, K, V> { void Take(ref TSelf self, K key); }
function memberRow(layout: Layout, number: uint32): PolicyInterface {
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
        return new PolicyInterface(member.name + "Items", pair ? ["T", "U"] : ["T"], move(head));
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
    let row = new PolicyInterface(member.name + "Items", move(parameters), move(head));
    row.constraints = outer === null ? "" : constraints(shapes, scopes, outer);
    return move(row);
}

// interface HashItems<T1, TResult> { TResult Hash(in T1 value); }
function signatureRow(layout: Layout, number: uint32, signature: TypeId): PolicyInterface {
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
    return new PolicyInterface(name + "Items", move(names), signatureHead(layout, number, name, count, parts));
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

function answerRow(layout: Layout, row: PolicyStruct, number: uint32): PolicyRow {
    const shapes: borrow<Shapes> = layout.shapes;
    const generics: borrow<Generics> = shapes.table.generics;
    const member = generics.asked.members.at(number);
    const form: borrow<GenericForm | null> = row.kind === policyClass ? generics.form(row.term) : null;
    const outer: borrow<Head | null> = form === null ? null : generics.head(form);
    const bound = boundMember(layout, member);
    const inner: borrow<Head | null> = bound === null ? null : generics.heads.of(bound.declared.declaration);
    const around = form === null ? null : generics.headNumber(form);
    const within = bound === null ? null : generics.heads.number(bound.declared.declaration);
    let scopes = new Scopes(new Root(row.owner, around, within, ""));
    if (row.kind === policyOptional) {
        return optionalRow(layout, row, number);
    }
    if (row.kind === policyExcluded) {
        return excludedRow(layout, row, number);
    }
    const self = new Written(row.self ?? (form === null ? row.term : form.type), 0);
    const own = row.self !== null && form !== null ? declaredType(shapes, form) : itemType(shapes, scopes, self);
    const place = new PolicyPlace(row.name, namesOf(outer), outer === null ? "" : constraints(shapes, scopes, outer));
    if (member.types === withSignature) {
        return overloadRow(layout, scopes, row, number, move(place));
    }
    if (bound === null) {
        const need: borrow<Need> = generics.asked.requirements.need(member.need);
        const second = member.types === withSecond ? row.contract : null;
        const types = new OperationTypes(own, is<TypeId>(second) ? closedItem(shapes, second) : null);
        const head = operationHead(layout, need, types, member.name);
        const contract = memberInterface(shapes, scopes, number, slotName(own), row.contract);
        return new PolicyRow(move(place), contract, move(head), operationAnswer(layout, row, need, types));
    }
    const asked = row.contract;
    if (asked === null) {
        throw new Error("The answer to a bound without its interface");
    }
    const contract = memberInterface(shapes, scopes, number, slotName(own), asked);
    const scope = contractScope(layout, scopes, bound, asked, self);
    const head = boundHead(layout, scopes, bound, new MemberScope(number, own, scope, inner), member.name);
    const primitive = row.primitive;
    if (primitive !== null) {
        const answer = primitiveAnswer(primitive, head, own);
        return new PolicyRow(move(place), contract, move(head), move(answer));
    }
    const answer = row.answer;
    if (answer === null) {
        return new PolicyRow(move(place), contract, move(head), new TextAnswer(noCall));
    }
    if (!is<Id<InstanceKey>>(answer)) {
        throw new Error("A native function that answers for an interface");
    }
    return new PolicyRow(move(place), contract, move(head), new CallAnswer(called(layout, row, answer, inner)));
}

// struct HashUint32 : HashItems<uint, uint> { public uint Hash(in uint value) => Numbers.Hash(value); }
function overloadRow(
    layout: Layout,
    scopes: mut<Scopes>,
    row: PolicyStruct,
    number: uint32,
    place: owned<PolicyPlace>,
): PolicyRow {
    const shapes: borrow<Shapes> = layout.shapes;
    const asked = row.contract;
    const answer = row.answer;
    if (asked === null || !is<Id<InstanceKey>>(answer)) {
        throw new Error("A function of several types without the one that is chosen");
    }
    const signature = shapes.table.generics.asked.requirements.terms().term(asked);
    const types = memberTypes(shapes, scopes, new AskedOf(row.need, asked), 0);
    const name = shapes.table.generics.asked.members.at(number).name;
    const contract = memberInterface(shapes, scopes, number, "", asked);
    const head = signatureHead(layout, number, name, shapes.program.types.parameterCount(signature), types);
    return new PolicyRow(move(place), contract, move(head), new CallAnswer(called(layout, row, answer, null)));
}

// struct AddInt32 : AddItems<int, int> { public int Add(in int self, in int other) => self + other; }
function primitiveAnswer(primitive: PrimitiveWitness, head: PolicyHead, own: Type): PolicyAnswer {
    let routine = new Routine(0, own);
    if (head.inputs.len() !== 2) {
        throw new Error("An operation that answers a member without two inputs");
    }
    const left = add(routine, new Syntax([head.inputs[0].name], []), own);
    const right = add(routine, new Syntax([head.inputs[1].name], []), own);
    if (!is<NumericOperation>(primitive)) {
        const joined = add(routine, new Syntax(["string.Concat(", ", ", ")"], [left, right]), own);
        return new OperationAnswer(move(routine), joined, "");
    }
    const result = add(routine, computed(own, primitive, new Operands(left, right, false)), own);
    return new OperationAnswer(move(routine), result, "");
}

// K and V of the interface in the source stand for the types with which this type answers it.
function contractScope(layout: Layout, scopes: mut<Scopes>, bound: BoundMember, asked: Subject, self: Written): uint32 {
    const contract = subjectAt(layout.shapes, scopes, asked, 0);
    let use = memberUse(layout, declaredArguments(layout.shapes, contract), bound.declared.declaration);
    giveContract(layout.shapes, scopes, use, contract);
    return scopes.answer(bound.contract, move(use), self);
}

// Box.Hash<K, KHash>: the arguments of the class come from the type that answers, and those of the function itself are the
// parameters of the member.
function called(layout: Layout, row: PolicyStruct, answer: Id<InstanceKey>, inner: Head | null): Applied {
    const shapes: borrow<Shapes> = layout.shapes;
    const generics: borrow<Generics> = shapes.table.generics;
    const routines: borrow<Routines> = shapes.table.routines;
    const body = routines.first(answer.position);
    let result = new Applied(body);
    const form: borrow<GenericForm | null> = generics.form(row.term);
    if (form !== null) {
        const head = generics.head(form);
        if (row.kind === policyClass) {
            result.owner = head.names();
        } else {
            let types: Type[] = [];
            let scopes = new Scopes(null);
            const scope = entered(shapes, scopes, new Written(row.term, 0));
            result.owner = argumentNames(shapes, scopes, head, scope, types);
            for (const type of types) {
                const policy = type.policy;
                if (policy !== null) {
                    result.policies.push(policy);
                }
            }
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

// U of the function is the U of the member, and its policies have the same questions.
function sameParameter(program: Program, wanted: HeadParameter, inner: Head | null): string {
    const position = parameterOf(program, wanted.subject);
    if (inner !== null && position !== null) {
        for (const row of inner.rows) {
            const at = parameterOf(program, row.subject);
            if (row.form === wanted.form && sameNumber(row.member, wanted.member) && at !== null && at === position) {
                return row.name;
            }
        }
    }
    throw new Error("A function with a parameter that its interface does not have");
}

function sameNumber(left: uint32 | null, right: uint32 | null): boolean {
    return left === null ? right === null : right !== null && left === right;
}

function parameterOf(program: Program, subject: Subject): uint32 | null {
    const shape = is<TypeId>(subject) ? program.types.at(subject).shape : null;
    return shape !== null && is<Variable>(shape) ? shape.position : null;
}

// struct SameMaybe<T, TSame> : SameItems<Maybe<T>> where TSame : struct, SameItems<T>
function optionalRow(layout: Layout, row: PolicyStruct, number: uint32): PolicyRow {
    const generics: borrow<Generics> = layout.shapes.table.generics;
    const member = generics.asked.members.at(number);
    const need: borrow<Need> = generics.asked.requirements.need(member.need);
    const fact: borrow<Fact> = need.fact;
    if (!is<Operate>(fact) || !equality(fact)) {
        throw new Error("An operation on a value that can be absent");
    }
    const name = `CompilerServices.${member.name}Items`;
    const policy = "T" + member.name;
    const place = new PolicyPlace(row.name, ["T", policy], ` where ${policy} : struct, ${name}<T>`);
    const own = new Type("global::Tsonic.Runtime.Maybe<T>");
    const text = `left.HasValue == right.HasValue && (!left.HasValue || default(${policy}).${member.name}(in left.Item, in right.Item))`;
    return new PolicyRow(
        move(place),
        `${name}<${own.keyword}>`,
        operationHead(layout, need, new OperationTypes(own, null), member.name),
        new TextAnswer(text),
    );
}

// struct NoTake<TSelf, K> : TakeItems<TSelf, K>
function excludedRow(layout: Layout, row: PolicyStruct, number: uint32): PolicyRow {
    const { name, parameters, constraints, head } = memberRow(layout, number);
    const contract = `CompilerServices.${name}<${parameters.join(", ")}>`;
    const place = new PolicyPlace(row.name, move(parameters), constraints);
    return new PolicyRow(move(place), contract, move(head), new TextAnswer(noCall));
}

function disposalAnswer(layout: Layout, row: PolicyStruct, own: Type): DisposalAnswer {
    const selected: borrow<Selection> = layout.shapes.selected;
    const task = row.constant;
    if (task === null || !task) {
        return new DisposalAnswer(own, null, false);
    }
    const report = selected.facts.driver.report;
    if (report === null) {
        throw new Error("Missing report for a background statement");
    }
    const method = selected.facts.bodies.instance(report);
    return new DisposalAnswer(own, method, selected.facts.needsExecutor(method));
}

function equality(fact: Operate): boolean {
    const form = fact.operation;
    return is<Relation>(form) && (form.same(relationEqual) || form.same(relationNotEqual));
}

function operationAnswer(layout: Layout, row: PolicyStruct, need: Need, types: OperationTypes): PolicyAnswer {
    const own = types.own;
    const fact: borrow<Fact> = need.fact;
    if (is<Choice>(fact)) {
        return fact.disposal ? disposalAnswer(layout, row, own) : new TextAnswer(testText(layout, row, own));
    }
    if (!is<Operate>(fact)) {
        throw new Error("A member without an operation");
    }
    const program: borrow<Program> = layout.shapes.program;
    const form = fact.operation;
    if (is<Relation>(form)) {
        const relation = equality(fact) ? relationEqual : form;
        return comparisonAnswer(program, row.term, relation, own);
    }
    let routine = new Routine(0, own);
    const second = fact.second;
    const domain = numeric(program.types.kind(row.term));
    if (domain === null) {
        throw new Error("An operation on a type that is no number");
    }
    if (fact.destinationFirst && second !== null) {
        return conversionAnswer(layout, second, row.term, own);
    }
    const contract = row.contract;
    const wanted = is<TypeId>(form) ? (program.types.open(form) && is<TypeId>(contract) ? contract : form) : null;
    if (wanted !== null) {
        return conversionAnswer(layout, row.term, wanted, closedItem(layout.shapes, wanted));
    }
    const operation = new OpenOperation(form, need.subject).close(domain, null);
    if (!is<NumericOperation>(operation)) {
        throw new Error("An operation that the type does not have");
    }
    const left = add(routine, new Syntax(["left"], []), own);
    const other = second === null ? null : add(routine, new Syntax(["right"], []), types.second ?? own);
    const result = add(routine, computed(own, operation, new Operands(left, other, false)), own);
    return new OperationAnswer(move(routine), result, "");
}

// The conversion between two closed types, as a closed function writes it.
function conversionAnswer(layout: Layout, from: TypeId, to: TypeId, type: Type): PolicyAnswer {
    const types: borrow<Types> = layout.shapes.program.types;
    const source = numeric(types.kind(from));
    if (source === null) {
        throw new Error("A conversion of a type that is no number");
    }
    const operation = new OpenOperation(to, from).close(source, numeric(types.kind(to)));
    if (!is<NumericConversion>(operation)) {
        throw new Error("A conversion that the type does not have");
    }
    let routine = new Routine(0, type);
    const value = add(routine, new Syntax(["value"], []), closedItem(layout.shapes, from));
    const result = add(routine, converted(type, operation, value), type);
    return new OperationAnswer(move(routine), result, "");
}

function comparisonAnswer(program: Program, type: TypeId, relation: Relation, own: Type): PolicyAnswer {
    let routine = new Routine(0, own);
    const payload = optionalPayload(program, type);
    const value = payload ?? type;
    if (tagged(program, value)) {
        throw new Error("A comparison of two unions through a parameter");
    }
    const suffix = payload === null ? "" : ".Item";
    const left = add(routine, new Syntax(["left" + suffix], []), own);
    const right = add(routine, new Syntax(["right" + suffix], []), own);
    const asked = new Comparison(relation, subjectOf(program, value));
    let result = add(routine, compared(program, value, asked, left, right), new Type("bool"));
    if (payload !== null) {
        const both = "left.HasValue == right.HasValue && (!left.HasValue || ";
        result = add(routine, new Syntax([both, ")"], [result]), new Type("bool"));
    }
    return new OperationAnswer(move(routine), result, "");
}

function add(routine: mut<Routine>, value: owned<Expression>, type: Type): uint32 {
    routine.expressions.push(move(value));
    routine.expressionSites.push(new Line("", 0, 0, true));
    routine.expressionTypes.push(type);
    return routine.expressions.len() - 1;
}

// A closed type passes a test always or never. A union passes it with some of its alternatives.
function testText(layout: Layout, row: PolicyStruct, own: Type): string {
    const constant = row.constant;
    if (constant !== null) {
        return constant ? "true" : "false";
    }
    let tags: string[] = [];
    for (const arm of row.passing) {
        tags.push(`${storedTag(layout.shapes, own, row.term, arm)}U`);
    }
    if (tags.len() === 0) {
        throw new Error("A test without an answer");
    }
    return `value.Tag is ${tags.join(" or ")}`;
}

// struct Number3 : Number<uint> { public uint Value => 3U; }
// struct Number<N> : Number<uint> where N : struct, Number<uint> { public uint Value => default(N).Value - 1U; }
function numberRow(layout: Layout, row: PolicyStruct): PolicyRow {
    const program: borrow<Program> = layout.shapes.program;
    const type = row.identity ? "uint" : numberOf(program, row.term);
    const contract = `global::Tsonic.Runtime.Number<${type}>`;
    let routine = new Routine(0, new Type(type));
    let names = new Map<uint32, string>();
    let parameters: string[] = [];
    let bounds = "";
    if (row.kind === policyNumber) {
        for (const variable of numberVariables(program, row.term)) {
            const name = `N${parameters.len() + 1}`;
            names.set(variable.position, name);
            parameters.push(name);
            bounds += ` where ${name} : struct, global::Tsonic.Runtime.Number<${numberOf(program, variable)}>`;
        }
    }
    const value = row.identity
        ? add(routine, identityLiteral(row.term), new Type(type))
        : numberValue(program, routine, row.term, names);
    return new PolicyRow(
        new PolicyPlace(row.name, move(parameters), bounds),
        contract,
        null,
        new OperationAnswer(move(routine), value, type),
    );
}

// typeid<string>() is the same number in a closed body.
function identityLiteral(term: TypeId): Literal {
    const literal = scalarLiteral(Scalar.typeKey(term.position));
    if (literal === null) {
        throw new Error("An identity without a number");
    }
    return literal;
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
