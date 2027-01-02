// A member that a type answers: its inputs and its result, in the interface and in each struct that has it. A member
// of a bound has the signature of the interface in the source, and every other member is an operation on the type itself.
import { Id } from "@base/identity/id";
import type { InstanceKey } from "@core/storage/key";
import { WrappingOperator } from "@names/declarations/core";
import type { DeclarationId } from "@names/declarations/declaration";
import type { ImplicitlyCopyable } from "@platform/core";
import { List, rowAt, rowCount } from "@platform/list";
import { Implementation, type Program, type StaticContract, type StaticMember } from "@program/rows/program";
import type { SelectedBody } from "@program/targets/control/bodies";
import { Requirements } from "@program/targets/needs/carry";
import { Choice, Constant, Fact, type Need, Operate } from "@program/targets/needs/need";
import { type Contract, effectNever } from "@program/targets/needs/range";
import { NumericOperator } from "@syntax/tokens/operators";
import { kindUnion } from "@types/domains/domains";
import { Relation } from "@types/domains/operators";
import { Types } from "@types/formation/formation";
import type { TypeId } from "@types/rows/type-rows";
import { constraints } from "../../layout/generic/bounds.js";
import type { Generics } from "../../layout/generic/classes.js";
import type { Head } from "../../layout/generic/heads.js";
import { type MemberRow, withSignature } from "../../layout/generic/members.js";
import type { AnswerRows, AnswerRow } from "../../layout/generic/rows.js";
import type { Layout } from "../../layout/layout.js";
import { selectedResult, storedInput, wholeUnion } from "../../layout/loan.js";
import { type Arguments, type Scopes, Use, Written } from "../../layout/scopes.js";
import { armType, slotType } from "../../layout/typing.js";
import { MemberHead, MemberInput } from "../../tree/member.js";
import { Type } from "../../tree/type.js";
import { bindingSlot } from "../frame/bindings.js";
import { lendsParameter } from "./declared.js";

// The member of the interface in the source, and the written functions that answer it.
export class BoundMember {
    readonly contract: DeclarationId;
    readonly declared: StaticMember;
    readonly answers: uint32[];

    constructor(contract: DeclarationId, declared: StaticMember, answers: owned<uint32[]>) {
        this.contract = contract;
        this.declared = declared;
        this.answers = move(answers);
    }
}

// Null for an operation or a test.
export function boundMember(layout: Layout, member: MemberRow): BoundMember | null {
    const program: borrow<Program> = layout.shapes.program;
    const contract = member.contract;
    const declaration = member.declaration;
    if (contract === null || declaration === null) {
        return null;
    }
    const rows: borrow<StaticContract | null> = program.rows.contract(contract);
    if (rows === null) {
        throw new Error("A bound without its interface");
    }
    for (let i: uint32 = 0; i < rowCount(rows.members); i += 1) {
        const declared = rowAt(rows.members, i);
        if (declared.declaration.same(declaration)) {
            return new BoundMember(contract, declared, answering(layout, contract, i));
        }
    }
    throw new Error("A bound without the member that is called");
}

function answering(layout: Layout, contract: DeclarationId, position: uint32): uint32[] {
    const implementations: borrow<List<Implementation>> = layout.shapes.program.rows.implementations;
    let result: uint32[] = [];
    let seen = new Set<uint32>();
    for (let i: uint32 = 0; i < rowCount(implementations); i += 1) {
        const row = rowAt(implementations, i);
        const proof = row.contract.same(contract) ? rowAt(row.methods, position) : null;
        const number = proof === null ? null : layout.shapes.table.routines.find(proof.method);
        if (number !== null && seen.insert(number)) {
            result.push(number);
        }
    }
    return move(result);
}

// The form of a member follows from the declared contract of all its implementations, used or not, so that one more call
// never changes it.
export function memberForms(layout: mut<Layout>): void {
    const generics: borrow<Generics> = layout.shapes.table.generics;
    for (let i: uint32 = 0; i < generics.asked.members.count(); i += 1) {
        const row = generics.asked.members.at(i);
        if (row.types === withSignature) {
            signatureForm(layout, i);
            continue;
        }
        const contract: borrow<Contract | null> = generics.asked.requirements.range(row.need).contract;
        const member = boundMember(layout, row);
        if (member === null || contract === null) {
            continue;
        }
        if (member.answers.len() !== 0) {
            layout.memberBodies.set(i, member.answers[0]);
        }
        if (contract.executor !== effectNever && !layout.executor.isEmpty()) {
            layout.memberExecutors.insert(i);
        }
        // A receiver whose part is returned has the form that the callers need for that loan.
        let keeps = contract.keepsReceiver;
        for (const number of member.answers) {
            const body = layout.shapes.body(number);
            const receiver = body.signature.receiver;
            const kept = receiver !== null && storedInput(layout.shapes, body, receiver, receiverType(layout, body));
            keeps = keeps || kept;
            if (kept && !contract.keepsReceiver && !contract.lendsReceiver) {
                throw new Error("An answer keeps a receiver that its interface only lends");
            }
            if (layout.shapes.table.routines.needsExecutor(number) && contract.executor === effectNever) {
                throw new Error("An answer needs an executor that its interface does not declare");
            }
        }
        if (keeps) {
            layout.keptReceivers.insert(i);
        }
    }
}

// A function with one body for each type of its argument. All of them take their inputs in one form.
function signatureForm(layout: mut<Layout>, number: uint32): void {
    for (const body of signatureAnswers(layout, number)) {
        if (!layout.memberBodies.containsKey(number)) {
            layout.memberBodies.set(number, body);
        }
        if (layout.shapes.table.routines.needsExecutor(body) && !layout.executor.isEmpty()) {
            layout.memberExecutors.insert(number);
        }
    }
}

function signatureAnswers(layout: Layout, number: uint32): uint32[] {
    const rows: borrow<AnswerRows> = layout.shapes.table.generics.answers;
    let result: uint32[] = [];
    for (let i: uint32 = 0; i < rows.count(); i += 1) {
        const row: borrow<AnswerRow> = rows.at(i);
        const answer = row.answer;
        if (row.member !== null && row.member === number && is<Id<InstanceKey>>(answer)) {
            result.push(layout.shapes.table.routines.first(answer.position));
        }
    }
    return move(result);
}

function receiverType(layout: Layout, body: SelectedBody): Type {
    const receiver = body.signature.receiver;
    if (receiver === null) {
        throw new Error("A function of an interface without a receiver");
    }
    return armType(layout.shapes, layout.shapes.sample(body.binding(receiver).type));
}

// The member in the types of one scope. In the interface those are its parameters, and in a struct the types that answer.
export class MemberScope {
    readonly number: uint32;
    // The type that answers.
    readonly self: Type;
    readonly scope: uint32;
    readonly inner: borrow<Head | null, inner>;

    constructor(number: uint32, self: Type, scope: uint32, inner: Head | null) {
        this.number = number;
        this.self = self;
        this.scope = scope;
        this.inner = inner;
    }
}

export function boundHead(
    layout: Layout,
    scopes: mut<Scopes>,
    member: BoundMember,
    place: MemberScope,
    name: string,
): MemberHead {
    const types: borrow<Types> = layout.shapes.program.types;
    const signature = member.declared.signature;
    const first = layout.memberBodies.get(place.number);
    const body: borrow<SelectedBody | null> = first === null ? null : layout.shapes.body(first);
    let inputs: MemberInput[] = [];
    const receiver = member.declared.receiver;
    if (receiver !== null) {
        let type = place.self;
        const kept = layout.keptReceivers.contains(place.number);
        type.address = kept;
        const changes = layout.shapes.table.interiorMembers.contains(place.number);
        inputs.push(new MemberInput("self", kept ? "" : receiver.mutable() || changes ? "ref " : "in ", type));
    }
    for (let i: uint32 = 0; i < types.parameterCount(signature); i += 1) {
        const declared = types.parameterType(signature, i);
        const slot = slotType(layout.shapes, scopes, new Written(declared, place.scope));
        const changes = layout.shapes.table.interiors.contains(declared.position);
        inputs.push(inputOf(layout, body, i, slot, new InputRole(types.open(declared), changes)));
    }
    const output = slotType(layout.shapes, scopes, new Written(types.resultType(signature), place.scope));
    let head = new MemberHead(name, resultOf(layout, body, output), move(inputs));
    head.executor = layout.memberExecutors.contains(place.number) ? layout.executor : "";
    const inner: borrow<Head | null> = place.inner;
    if (inner !== null) {
        head.parameters = inner.names();
        head.constraints = constraints(layout.shapes, scopes, inner);
    }
    return move(head);
}

class InputRole implements ImplicitlyCopyable {
    // The interface declares it with a parameter.
    readonly open: boolean;
    // Some type of that parameter has a place that a read changes.
    readonly changes: boolean;

    constructor(open: boolean, changes: boolean) {
        this.open = open;
        this.changes = changes;
    }
}

// Without a body every answer is an operation of C#, which only reads.
function inputOf(layout: Layout, body: SelectedBody | null, index: uint32, slot: Type, role: InputRole): MemberInput {
    if (body === null) {
        return new MemberInput(`value${index + 1}`, "in ", slot);
    }
    const id = rowAt(body.signature.parameters, index);
    const passed = bindingSlot(layout, body, id, slot).mode;
    // An interface takes `in V` for a type that it does not know, so a number for V comes by reference as well.
    let type = slot;
    type.scalar = type.scalar && !role.open;
    type.interior = type.interior || role.changes;
    const local = bindingSlot(layout, body, id, type);
    let input = new MemberInput(body.binding(id).name ?? `value${index + 1}`, local.mode, local.type);
    input.passed = passed;
    return move(input);
}

function resultOf(layout: Layout, body: SelectedBody | null, output: Type): Type {
    if (body === null) {
        return output;
    }
    const whole = lendsParameter(layout.shapes, body) || wholeUnion(layout.shapes.selected.unions.result(body.number));
    const definition = layout.shapes.table.routines.definition(body.number);
    return selectedResult(definition, output, body.signature.result, whole);
}

// TResult Hash(in T1 value): `types` are the inputs and then the result, if there is one.
export function signatureHead(layout: Layout, number: uint32, name: string, count: uint32, types: Type[]): MemberHead {
    const first = layout.memberBodies.get(number);
    const body: borrow<SelectedBody | null> = first === null ? null : layout.shapes.body(first);
    let inputs: MemberInput[] = [];
    for (let i: uint32 = 0; i < count; i += 1) {
        inputs.push(inputOf(layout, body, i, types[i], new InputRole(true, false)));
    }
    const output = types.len() === count ? new Type("void") : types[count];
    let head = new MemberHead(name, resultOf(layout, body, output), move(inputs));
    head.executor = layout.memberExecutors.contains(number) ? layout.executor : "";
    return move(head);
}

// The type that an operation works on, and its second one if that is another type.
export class OperationTypes {
    readonly own: Type;
    readonly second: Type | null;

    constructor(own: Type, second: Type | null) {
        this.own = own;
        this.second = second;
    }
}

// bool Less(in T left, in T right), T Add(in T left, in T right), byte ToByte(in T value), T FromUint(in uint value),
// bool IsText(in T value)
export function operationHead(layout: Layout, need: Need, types: OperationTypes, name: string): MemberHead {
    const type = types.own;
    const fact: borrow<Fact> = need.fact;
    if (is<Constant>(fact)) {
        return new MemberHead(name, new Type("uint"), []);
    }
    if (is<Choice>(fact)) {
        // A union has one tag for each alternative of its declaration, whether it is a value or a loan.
        const union = layout.shapes.program.types.kind(need.subject).same(kindUnion);
        return union
            ? new MemberHead(name, truth(), [new MemberInput("tag", "", new Type("uint"))])
            : new MemberHead(name, truth(), [new MemberInput("value", "in ", type)]);
    }
    if (!is<Operate>(fact)) {
        throw new Error("A member without an operation");
    }
    const form = fact.operation;
    if (is<Relation>(form)) {
        return new MemberHead(name, truth(), [
            new MemberInput("left", "in ", type),
            new MemberInput("right", "in ", type),
        ]);
    }
    if (is<NumericOperator | WrappingOperator>(form)) {
        let inputs: MemberInput[] = [new MemberInput("left", "in ", type)];
        if (fact.second !== null) {
            // The count of a shift can have a type of its own.
            inputs.push(new MemberInput("right", "in ", types.second ?? type));
        }
        return new MemberHead(name, type, move(inputs));
    }
    const fixed = fact.second;
    if (fact.destinationFirst && fixed !== null) {
        return new MemberHead(name, type, [new MemberInput("value", "in ", armType(layout.shapes, fixed))]);
    }
    const result = types.second ?? armType(layout.shapes, form);
    return new MemberHead(name, result, [new MemberInput("value", "in ", type)]);
}

function truth(): Type {
    let type = new Type("bool");
    type.scalar = true;
    return type;
}

// The scope of the interface for one type that answers it. The parameters of the member itself keep their names.
export function memberUse(layout: Layout, types: owned<Arguments>, member: DeclarationId): Use {
    const requirements: borrow<Requirements> = layout.shapes.table.generics.asked.requirements;
    const formals = layout.shapes.table.definitions.formals(member);
    for (let i: uint32 = 0; i < rowCount(formals); i += 1) {
        const type: TypeId = rowAt(formals, i).type;
        types.add(type, new Written(type, 0));
    }
    let use = new Use(move(types), 0);
    use.give(requirements.of(member), null);
    return move(use);
}
