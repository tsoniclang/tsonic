// The parameters of a function and what a call gives for them: first those of the class, then those of the function.
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Call as Calling } from "@core/bodies/expressions";
import { type BindingRef, ExpressionRef, type Occurrence } from "@core/bodies/structure";
import { type ClosureKey, type ExternalKey, InstanceKey, OverloadKey, RequirementKey } from "@core/storage/key";
import { CallSignature } from "@core/storage/signature";
import { MachineTarget } from "@core/operations/machine";
import type { DeclarationId } from "@names/declarations/declaration";
import type { ImplicitlyCopyable } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Program, StaticMember } from "@program/rows/program";
import { Declared, type Invocation, type SelectedBody, Target } from "@program/targets/control/bodies";
import type { Use as Operand } from "@program/targets/control/events";
import type { Definitions, Formal } from "@program/targets/definitions";
import type { Requirements } from "@program/targets/needs/carry";
import { Call, Fact, type Requirement, type Site } from "@program/targets/needs/need";
import { optionalPayload } from "@program/types/type-contents";
import { Types } from "@types/formation/formation";
import { PassingMode, type TypeId, TypeRange } from "@types/rows/type-rows";
import { typeOwner } from "../../layout/application.js";
import { declaredArguments, entered, giveContract, typeArguments } from "../../layout/generic/arguments.js";
import { constraints } from "../../layout/generic/bounds.js";
import type { GenericForm, Generics } from "../../layout/generic/classes.js";
import { storedInput } from "../../layout/loan.js";
import { Arguments, CallOrigin, Root, Scopes, TypeOrigin, Use, Written } from "../../layout/scopes.js";
import type { Shapes, ShapeTable } from "../../layout/size.js";
import { argumentNames, foreignType, itemType, slotType } from "../../layout/typing.js";
import { tagged } from "../../layout/union.js";
import { Applied } from "../../tree/applied.js";
import type { Routine } from "../../tree/routine.js";
import { slotName, type Type } from "../../tree/type.js";
import type { Source } from "../frame/source.js";
import { expressionType, itemSlot } from "./declared.js";
import { memberText, type Question, questionAt } from "./question.js";

// How a call gives its result: a value, or a loan. Null for an operation of the language, such as new Error.
export function givenMode(program: Program, invocation: Invocation): PassingMode | null {
    const signature = invocation.signature;
    if (is<CallSignature>(signature)) {
        return signature.content;
    }
    return is<MachineTarget>(invocation.target) ? null : new PassingMode(program.types.resultBinding(signature).access);
}

// Whether the result of a call belongs to the caller.
export function givesOwned(program: Program, invocation: Invocation): boolean {
    const mode = givenMode(program, invocation);
    return mode !== null && mode.owned();
}

// The form of the class around a function. Null for a function outside of a generic class.
function around(shapes: Shapes, number: uint32): borrow<GenericForm | null, shapes> {
    const table: borrow<ShapeTable> = shapes.table;
    const owner = shapes.program.instance(table.routines.root(number)).application.owner;
    return owner === null ? null : table.generics.form(owner);
}

// The terms of a body stand for the parameters of its function and of the class around it.
export function bodyScopes(shapes: Shapes, body: SelectedBody): Scopes {
    const program: borrow<Program> = shapes.program;
    const generics: borrow<Generics> = shapes.table.generics;
    const definitions: borrow<Definitions> = shapes.table.definitions;
    const own = shapes.table.routines.owner(body.number);
    if (own === null) {
        return new Scopes(new Root(null, null, null, ""));
    }
    const form = around(shapes, body.number);
    const outer = form === null ? null : generics.headNumber(form);
    const inner = generics.routineNumber(shapes.table.routines.root(body.number));
    let root = new Root(own, outer, inner, "");
    for (let i: uint32 = 0; ; i += 1) {
        const parameter = program.types.parameterAt(own, i);
        if (parameter === null) {
            break;
        }
        const named = definitions.receiverParameter(own, parameter);
        if (named !== null) {
            root.aliases.add(parameter, new Written(named, 0));
        }
    }
    return new Scopes(move(root));
}

// Gives the function of a body its parameters and their bounds.
export function openParameters(shapes: Shapes, body: SelectedBody, scopes: mut<Scopes>, row: mut<Routine>): void {
    const generics: borrow<Generics> = shapes.table.generics;
    if (is<Id<ClosureKey>>(body.id) && !mentions(shapes, body)) {
        return;
    }
    const form = around(shapes, body.number);
    if (form !== null) {
        const head = generics.head(form);
        row.ownerParameters = head.names();
        row.ownerConstraints = constraints(shapes, scopes, head);
    }
    const inner = generics.routine(shapes.table.routines.root(body.number));
    if (inner !== null) {
        row.ownParameters = inner.names();
        row.ownConstraints = constraints(shapes, scopes, inner);
    }
    for (const name of row.ownerParameters) {
        row.taken.insert(name);
    }
    for (const name of row.ownParameters) {
        row.taken.insert(name);
    }
}

// Whether the text of an arrow has a parameter of the function around it. The class of one without has no parameters.
function mentions(shapes: Shapes, body: SelectedBody): boolean {
    const program: borrow<Program> = shapes.program;
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        if (program.types.open(rowAt(body.bindings, i).type)) {
            return true;
        }
    }
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        if (program.types.open(body.expression(body.expressionRef(i)).type)) {
            return true;
        }
    }
    const own = shapes.table.routines.owner(body.number);
    if (own === null) {
        return false;
    }
    const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
    const path = shapes.table.routines.path(body.number);
    const needs = requirements.declared().of(own);
    for (let i: uint32 = 0; i < needs.count(); i += 1) {
        const sites: borrow<List<Site>> = requirements.need(needs.at(i)).sites;
        for (let j: uint32 = 0; j < rowCount(sites); j += 1) {
            if (rowAt(sites, j).path === path) {
                return true;
            }
        }
    }
    return false;
}

// What stands between `<` and `>` where the class of an arrow is made: the parameters of the function around it.
export function arrowArguments(shapes: Shapes, body: SelectedBody): string {
    if (!mentions(shapes, body)) {
        return "";
    }
    const generics: borrow<Generics> = shapes.table.generics;
    const form = around(shapes, body.number);
    let names: string[] = form === null ? [] : generics.head(form).names();
    const inner = generics.routine(shapes.table.routines.root(body.number));
    if (inner !== null) {
        for (const name of inner.names()) {
            names.push(name.clone());
        }
    }
    return names.len() === 0 ? "" : `<${names.join(", ")}>`;
}

// A written function and the scope in which its parameters stand for what one call gives.
export class Called {
    readonly body: uint32;
    readonly scope: uint32;

    constructor(body: uint32, scope: uint32) {
        this.body = body;
        this.scope = scope;
    }
}

class Answer implements ImplicitlyCopyable {
    readonly member: uint32;
    readonly body: uint32 | null;

    constructor(member: uint32, body: uint32 | null) {
        this.member = member;
        this.body = body;
    }
}

// A call through a bound: default(R).Keeps or CompilerServices.Hash<K>, and the scope of its interface.
export class MemberCall {
    readonly text: string;
    readonly member: uint32;
    // A written function that answers it. Null if every answer is an operation of C#.
    readonly body: uint32 | null;
    // The function type in the parameters of the interface. It has no receiver.
    readonly signature: TypeId;
    readonly owner: TypeId;
    readonly scope: uint32;

    constructor(text: string, answer: Answer, signature: TypeId, owner: TypeId, scope: uint32) {
        this.text = text;
        this.member = answer.member;
        this.body = answer.body;
        this.signature = signature;
        this.owner = owner;
        this.scope = scope;
    }
}

// Adds the parameters of a function and the types that a call gives for them.
function addActuals(shapes: Shapes, types: mut<Arguments>, own: DeclarationId, actuals: TypeId[]): void {
    const formals = shapes.table.definitions.formals(own);
    for (let i: uint32 = 0; i < rowCount(formals); i += 1) {
        const formal: borrow<Formal> = rowAt(formals, i);
        if (i < actuals.len()) {
            types.add(formal.type, new Written(actuals[i], 0));
        }
    }
}

function actualsOf(program: Program, actuals: TypeRange): TypeId[] {
    let result: TypeId[] = [];
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        result.push(program.types.argument(actuals, i));
    }
    return move(result);
}

function classArguments(shapes: Shapes, owner: TypeId | null): Arguments {
    return owner === null || shapes.table.generics.form(owner) === null
        ? new Arguments()
        : typeArguments(shapes, new Written(owner, 0));
}

// The requirements of the class and then those of the function, as shared lists them for a call.
function ordered(shapes: Shapes, owner: TypeId | null, own: DeclarationId): IdList<Requirement> {
    const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
    const base = owner === null ? null : typeOwner(shapes.program, shapes.table.definitions, owner);
    let result = new IdList<Requirement>();
    if (base !== null && !base.same(own)) {
        const first = requirements.of(base);
        for (let i: uint32 = 0; i < first.count(); i += 1) {
            result.append(first.at(i));
        }
    }
    const rest = requirements.of(own);
    for (let i: uint32 = 0; i < rest.count(); i += 1) {
        result.append(rest.at(i));
    }
    return move(result);
}

// A call with closed types, or a function that is used as a value.
export function closedUse(shapes: Shapes, target: Id<InstanceKey>): Use {
    const program: borrow<Program> = shapes.program;
    const generics: borrow<Generics> = shapes.table.generics;
    const requirements: borrow<Requirements> = generics.asked.requirements;
    const key = program.instance(target).application;
    const own = program.rows.sourceOwner(target);
    let types = classArguments(shapes, key.owner);
    if (own === null) {
        return new Use(move(types), 0);
    }
    let actuals: TypeId[] = [];
    for (let i: uint32 = 0; i < key.actuals.count; i += 1) {
        actuals.push(program.at(key.actuals, i));
    }
    addActuals(shapes, types, own, actuals);
    let use = new Use(move(types), 0);
    use.give(requirements.of(own), target);
    const owner = key.owner;
    const base = owner === null ? null : typeOwner(program, shapes.table.definitions, owner);
    if (owner !== null && base !== null && !base.same(own)) {
        use.give(requirements.of(base), new TypeOrigin(null, owner));
    }
    return move(use);
}

function callQuestion(shapes: Shapes, body: SelectedBody, call: Calling<Operand, Invocation>): Question {
    const question = questionAt(shapes, body, call.invoke, fact => is<Call>(fact));
    if (question === null) {
        throw new Error("An open call without its requirements");
    }
    return move(question);
}

// The written function behind a call. Null for a native operation, a function value or a call through a bound.
export function calledOf(
    source: Source,
    scopes: mut<Scopes>,
    id: ExpressionRef,
    call: Calling<Operand, Invocation>,
): Called | null {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const program: borrow<Program> = shapes.program;
    const target: borrow<Target> = call.target.target;
    const old = scopes.called(id.position);
    if (is<Id<InstanceKey>>(target)) {
        const body = shapes.table.routines.first(target.position);
        const own = program.rows.sourceOwner(target);
        if (old !== null) {
            return new Called(body, old);
        }
        const scope = scopes.enter(own, null, closedUse(shapes, target));
        return new Called(body, scopes.call(id.position, scope));
    }
    const key = is<Declared>(target) ? target.key : null;
    if (!is<InstanceKey>(key) || key.made()) {
        return null;
    }
    const own = key.declaration();
    const body = shapes.table.routines.written(own);
    if (old !== null) {
        return new Called(body, old);
    }
    let types = classArguments(shapes, key.owner);
    addActuals(shapes, types, own, actualsOf(program, key.actuals));
    const question = callQuestion(shapes, source.body, call);
    let use = new Use(move(types), 0);
    use.give(ordered(shapes, key.owner, own), new CallOrigin(source.body.id, question.need, question.site));
    const scope = scopes.enter(own, null, move(use));
    return new Called(body, scopes.call(id.position, scope));
}

// Whether the call is the copy of a value of type T, which no function of the program makes: Ask.Copy(x).
export function madeCopy(target: Target): boolean {
    const key = is<Declared>(target) ? target.key : null;
    return is<InstanceKey>(key) && key.made();
}

// The member that a type answers behind a call. Null for every other call.
export function memberCall(
    source: Source,
    scopes: mut<Scopes>,
    id: ExpressionRef,
    call: Calling<Operand, Invocation>,
): MemberCall | null {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const program: borrow<Program> = shapes.program;
    const generics: borrow<Generics> = shapes.table.generics;
    const target: borrow<Target> = call.target.target;
    const key = is<Declared>(target) ? target.key : null;
    if (!is<RequirementKey | OverloadKey>(key)) {
        return null;
    }
    const question = callQuestion(shapes, source.body, call);
    const text = memberText(shapes, scopes, source.body, question);
    const member = generics.asked.members.number(question.need);
    if (text === null || member === null) {
        throw new Error("A call through a bound without its answer");
    }
    const answer = new Answer(member, source.layout.memberBodies.get(member));
    if (is<OverloadKey>(key)) {
        return new MemberCall(text.with(""), answer, key.signature, key.owner, 0);
    }
    const declared = contractMember(shapes, key);
    const old = scopes.called(id.position);
    let scope = old ?? 0;
    if (old === null) {
        const contract = program.types.nominalOwner(key.contract);
        const asked = new Written(key.contract, 0);
        let types = declaredArguments(shapes, asked);
        addActuals(shapes, types, key.member, actualsOf(program, key.actuals));
        let use = new Use(move(types), 0);
        use.give(ordered(shapes, key.owner, key.member), new CallOrigin(source.body.id, question.need, question.site));
        giveContract(shapes, scopes, use, asked);
        scope = scopes.answer(contract, move(use), new Written(key.owner, 0));
        scopes.call(id.position, scope);
    }
    const head = generics.heads.of(key.member);
    let types: Type[] = [];
    let own = "";
    if (head !== null) {
        own = argumentNames(shapes, scopes, head, scope, types).join(", ");
    }
    return new MemberCall(text.with(own), answer, declared.signature, key.owner, scope);
}

function contractMember(shapes: Shapes, key: RequirementKey): StaticMember {
    const contract = shapes.table.definitions.contract(key.contract);
    if (contract !== null) {
        for (let i: uint32 = 0; i < rowCount(contract.members); i += 1) {
            const member = rowAt(contract.members, i);
            if (member.declaration.same(key.member)) {
                return member;
            }
        }
    }
    throw new Error("A bound without the member that is called");
}

// What a call writes between `<` and `>`.
export function callArguments(shapes: Shapes, scopes: mut<Scopes>, called: Called): Applied {
    return application(shapes, scopes, called.body, called.scope);
}

function application(shapes: Shapes, scopes: mut<Scopes>, body: uint32, scope: uint32): Applied {
    const generics: borrow<Generics> = shapes.table.generics;
    let result = new Applied(body);
    let types: Type[] = [];
    const form = around(shapes, body);
    if (form !== null) {
        result.owner = argumentNames(shapes, scopes, generics.head(form), scope, types);
    }
    const head = generics.routine(shapes.table.routines.root(body));
    if (head !== null) {
        result.own = argumentNames(shapes, scopes, head, scope, types);
    }
    return move(result);
}

// One application of a function outside of any body, such as an export.
export function closedApplication(shapes: Shapes, target: Id<InstanceKey>): Applied {
    let scopes = new Scopes(new Root(null, null, null, ""));
    const scope = scopes.enter(shapes.program.rows.sourceOwner(target), null, closedUse(shapes, target));
    return application(shapes, scopes, shapes.table.routines.first(target.position), scope);
}

// The type of an input or of the result, as the called function declares it: Maybe<uint> for the `V | null` of a Map.
export function formalSlot(shapes: Shapes, scopes: mut<Scopes>, called: Called, input: BindingRef | null): Type {
    const body = shapes.table.routines.body(called.body);
    const declared = input === null ? body.signature.result.type : body.binding(input).type;
    const term = new Written(declared, called.scope);
    let type = slotType(shapes, scopes, term);
    const value = optionalPayload(shapes.program, declared) ?? declared;
    // Another application of the function can need the value through `ref`.
    type.interior = type.interior || shapes.table.interiors.contains(value.position);
    return type;
}

// The same for a member of an interface. Null is its result, and the receiver has the type that answers.
export function memberSlot(shapes: Shapes, scopes: mut<Scopes>, call: MemberCall, input: uint32 | null): Type {
    const types: borrow<Types> = shapes.program.types;
    const declared = input === null ? types.resultType(call.signature) : types.parameterType(call.signature, input);
    return slotType(shapes, scopes, new Written(declared, call.scope));
}

// Shared can select a narrower union for the input of one call. The one declaration has the written union.
export function formalType(shapes: Shapes, body: uint32, input: BindingRef, type: TypeId): TypeId {
    const declared = shapes.table.routines.body(body).binding(input).type;
    return !tagged(shapes.program, type) || shapes.program.types.open(declared) ? type : declared;
}

// Whether the called function keeps a loan of its receiver. All answers of a member take the receiver in one form.
export function keptReceiver(source: Source, scopes: mut<Scopes>, called: Called): boolean {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const body = shapes.table.routines.body(called.body);
    const receiver = body.signature.receiver;
    return receiver !== null && storedInput(shapes, body, receiver, formalSlot(shapes, scopes, called, receiver));
}

// An input of a native operation, or its result.
export class Passed implements ImplicitlyCopyable {
    readonly type: TypeId;
    // The position without the receiver. Null for the result.
    readonly index: uint32 | null;

    constructor(type: TypeId, index: uint32 | null) {
        this.type = type;
        this.index = index;
    }
}

// The expression whose type names the class of a native operation: its receiver, or the new object.
export function calledOn(call: Calling<Operand, Invocation>, id: ExpressionRef): ExpressionRef {
    const receiver: borrow<Operand | null> = call.receiver;
    return receiver === null ? id : receiver.expression;
}

// What a call writes for the parameters of a function of .NET: N7<Header, T>(caller, 3U). Empty for every other operation,
// since C# reads the parameters of a class from its receiver.
export function nativeArguments(
    source: Source,
    scopes: mut<Scopes>,
    call: Calling<Operand, Invocation>,
    target: Id<ExternalKey>,
): string[] {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const program: borrow<Program> = shapes.program;
    const row = program.external(target);
    const application = row.application;
    let result: string[] = [];
    if (shapes.table.routines.operation(target) === null) {
        return move(result);
    }
    const owner = application.owner;
    if (owner !== null) {
        // Foreign says nothing of the class behind it, and an object that is made has no receiver.
        const made = row.constructs();
        if (!made && !foreignType(shapes, owner).foreign()) {
            return move(result);
        }
        const at: borrow<Occurrence> = call.invoke.node;
        if (!is<ExpressionRef>(at)) {
            throw new Error("A call outside of an expression");
        }
        const place = made ? at : calledOn(call, at);
        const whole = scopes.resolved(program, new Written(source.body.expression(place).type, 0));
        for (let i: uint32 = 0; i < program.types.argumentCount(whole.type); i += 1) {
            result.push(slotName(itemType(shapes, scopes, whole.part(program.types.argument(whole.type, i)))));
        }
        return move(result);
    }
    const question = questionAt(shapes, source.body, call.invoke, fact => is<Call>(fact));
    const fact: borrow<Fact | null> =
        question === null ? null : shapes.table.generics.asked.requirements.need(question.need).fact;
    const open = fact !== null && is<Call>(fact) ? fact.open : null;
    for (let i: uint32 = 0; i < application.actuals.count; i += 1) {
        const type = is<InstanceKey>(open)
            ? program.types.argument(open.actuals, i)
            : program.at(application.actuals, i);
        result.push(slotName(itemType(shapes, scopes, new Written(type, 0))));
    }
    return move(result);
}

// The type of an input or of the result of a native operation, as its class declares it.
export function operationSlot(
    source: Source,
    scopes: mut<Scopes>,
    place: ExpressionRef,
    target: Id<ExternalKey>,
    passed: Passed,
): Type {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const input = passed.index;
    const program: borrow<Program> = shapes.program;
    const row = program.external(target);
    const pattern = row.pattern;
    if (row.application.owner === null || pattern === null || shapes.table.routines.operation(target) === null) {
        return slotType(shapes, scopes, new Written(passed.type, 0));
    }
    const owner = scopes.resolved(program, new Written(source.body.expression(place).type, 0));
    if (input === null && row.constructs()) {
        return slotType(shapes, scopes, owner);
    }
    const declared = input === null ? program.types.resultType(pattern) : program.types.parameterType(pattern, input);
    const scope = nativeScope(shapes, scopes, owner);
    return slotType(shapes, scopes, new Written(declared, scope));
}

// A class of .NET has no extra parameters, so its declaration only names its types.
function nativeScope(shapes: Shapes, scopes: mut<Scopes>, owner: Written): uint32 {
    if (shapes.table.generics.form(owner.type) !== null) {
        return entered(shapes, scopes, owner);
    }
    const old = scopes.known(owner);
    if (old !== null) {
        return old;
    }
    const use = new Use(declaredArguments(shapes, owner), owner.scope);
    return scopes.enter(typeOwner(shapes.program, shapes.table.definitions, owner.type), owner, move(use));
}

// What an operation stores into a container has the form of its elements. Null if the receiver is no container.
export function elementSlot(source: Source, scopes: mut<Scopes>, receiver: Operand, type: TypeId): Type | null {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const owner = expressionType(shapes, scopes, source.body, receiver.expression);
    if (owner.viewItem.isEmpty() || owner.optional) {
        return null;
    }
    const item = itemSlot(shapes, scopes, owner, type);
    return item.keyword === owner.viewItem ? item : null;
}

// The form of a value that a machine operation stores outside of a container.
export function storedSlot(source: Source, scopes: mut<Scopes>, id: ExpressionRef, use: Operand, type: TypeId): Type {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const body: borrow<SelectedBody> = source.body;
    if (body.expression(use.expression).type.same(type)) {
        return expressionType(shapes, scopes, body, use.expression);
    }
    // An exchange hands out the value that was there, so its result has the type of the place.
    return slotType(shapes, scopes, new Written(type, 0));
}
