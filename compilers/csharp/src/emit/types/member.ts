// The one member of a policy: its inputs and its result, in the interface and in each struct that answers it. A member
// of a bound has the signature of the interface in the source, and every other member is an operation on the type itself.
import { WrappingOperator } from "@names/declarations/core";
import type { DeclarationId } from "@names/declarations/declaration";
import { List, rowAt, rowCount } from "@platform/list";
import { Implementation, type Program, type StaticContract, type StaticMember } from "@program/rows/program";
import type { SelectedBody } from "@program/targets/control/bodies";
import { Requirements } from "@program/targets/needs/carry";
import { Choice, Fact, type Need, Operate } from "@program/targets/needs/need";
import { type Contract, effectNever } from "@program/targets/needs/range";
import { NumericOperator } from "@syntax/tokens/operators";
import { Relation } from "@types/domains/operators";
import { Types } from "@types/formation/formation";
import type { TypeId } from "@types/rows/type-rows";
import { constraints } from "../../layout/generic/bounds.js";
import type { Generics } from "../../layout/generic/classes.js";
import type { Head } from "../../layout/generic/heads.js";
import type { PolicyMember } from "../../layout/generic/members.js";
import type { Layout } from "../../layout/layout.js";
import { selectedResult, storedInput, wholeUnion } from "../../layout/loan.js";
import { type Arguments, type Scopes, Use, Written } from "../../layout/scopes.js";
import { armType, slotType } from "../../layout/typing.js";
import { PolicyHead, PolicyInput } from "../../tree/policy.js";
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
export function boundMember(layout: Layout, member: PolicyMember): BoundMember | null {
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
        if (contract.keepsReceiver) {
            layout.keptReceivers.insert(i);
        }
        for (const number of member.answers) {
            const body = layout.shapes.body(number);
            const receiver = body.signature.receiver;
            const kept = receiver !== null && storedInput(layout.shapes, body, receiver, receiverType(layout, body));
            if (kept && !contract.keepsReceiver) {
                throw new Error("An answer keeps a receiver that its interface only lends");
            }
            if (layout.shapes.table.routines.needsExecutor(number) && contract.executor === effectNever) {
                throw new Error("An answer needs an executor that its interface does not declare");
            }
        }
    }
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
): PolicyHead {
    if (member.answers.len() === 0) {
        throw new Error("A member of a bound that no selected class answers");
    }
    const types: borrow<Types> = layout.shapes.program.types;
    const signature = member.declared.signature;
    const body = layout.shapes.body(member.answers[0]);
    let inputs: PolicyInput[] = [];
    const receiver = member.declared.receiver;
    if (receiver !== null) {
        let type = place.self;
        const kept = layout.keptReceivers.contains(place.number);
        type.address = kept;
        inputs.push(new PolicyInput("self", kept ? "" : receiver.mutable() ? "ref " : "in ", type));
    }
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const id = rowAt(body.signature.parameters, i);
        const slot = slotType(layout.shapes, scopes, new Written(types.parameterType(signature, i), place.scope));
        const local = bindingSlot(layout, body, id, slot);
        inputs.push(new PolicyInput(body.binding(id).name ?? `value${i + 1}`, local.mode, local.type));
    }
    const output = slotType(layout.shapes, scopes, new Written(types.resultType(signature), place.scope));
    const whole = lendsParameter(layout.shapes, body) || wholeUnion(layout.shapes.selected.unions.result(body.number));
    const definition = layout.shapes.table.routines.definition(body.number);
    let head = new PolicyHead(name, selectedResult(definition, output, body.signature.result, whole), move(inputs));
    head.executor = layout.memberExecutors.contains(place.number) ? layout.executor : "";
    const inner: borrow<Head | null> = place.inner;
    if (inner !== null) {
        head.parameters = inner.names();
        head.constraints = constraints(layout.shapes, scopes, inner);
    }
    return move(head);
}

// bool Same(in T left, in T right), T Add(in T left, in T right), byte ToByte(in T value), bool IsText(in T value)
export function operationHead(layout: Layout, need: Need, type: Type, name: string): PolicyHead {
    const fact: borrow<Fact> = need.fact;
    if (is<Choice>(fact)) {
        return new PolicyHead(name, truth(), [new PolicyInput("value", "in ", type)]);
    }
    if (!is<Operate>(fact)) {
        throw new Error("A member without an operation");
    }
    const form = fact.operation;
    if (is<Relation>(form)) {
        return new PolicyHead(name, truth(), [
            new PolicyInput("left", "in ", type),
            new PolicyInput("right", "in ", type),
        ]);
    }
    if (is<NumericOperator | WrappingOperator>(form)) {
        let inputs: PolicyInput[] = [new PolicyInput("left", "in ", type)];
        const second = fact.second;
        if (second !== null) {
            // The count of a shift can have a type of its own.
            const other = second.same(need.subject) ? type : armType(layout.shapes, second);
            inputs.push(new PolicyInput("right", "in ", other));
        }
        return new PolicyHead(name, type, move(inputs));
    }
    const result = armType(layout.shapes, form);
    return new PolicyHead(name, result, [new PolicyInput("value", "in ", type)]);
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
