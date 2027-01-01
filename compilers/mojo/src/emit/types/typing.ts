import { parameterIndex, parameterType, variablePosition } from "./parameters.js";
import { genericClass, type Generics, openField } from "../../layout/generic.js";
import type { InstanceKey, ClosureKey } from "@core/storage/key";
import { Host, type Target, type Invocation } from "@program/targets/control/bodies";
import type { UnionSupply } from "@program/targets/publication/select";
import { rowCount, rowAt } from "@platform/list";
import { ClassType } from "@types/rows/type-rows";
import { carrierType } from "./carrier.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ClassLayout, Field } from "@core/storage/layout";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import {
    type Kind,
    kindArray,
    kindAsyncSequence,
    kindCallable,
    kindInterface,
    kindList,
    kindString,
    kindSequence,
    kindStaticValue,
    kindTask,
    kindUnion,
    kindVoid,
} from "@types/domains/domains";
import { Variable, type PassingMode, type TypeId } from "@types/rows/type-rows";
import { fieldAt, fieldRun, ownStruct, rawPointer } from "../../layout/class.js";
import { NativeOrigins, loanForm, loanMaybe, loanUnion, loanValue, loanView, loanWide } from "../../layout/loan.js";
import { foreignClassName } from "../../layout/release.js";
import { nativeCount, typeName } from "../../layout/shape.js";
import { dispatched, onlyArm, shaped, absence } from "../../layout/union.js";
import {
    runtimeAsyncSequence,
    runtimeBox,
    runtimeKeep,
    runtimeKeepMaybe,
    runtimeReadof,
    RuntimeName,
    runtimeReturned,
    runtimeSpace,
    runtimeTask,
    runtimeWhich,
} from "../../runtime/catalog.js";
import { Binding, temporary } from "../../tree/binding.js";
import {
    Intrinsic,
    intrinsicArray,
    intrinsicChange,
    intrinsicList,
    intrinsicNoneType,
    intrinsicOptional,
    intrinsicPointer,
    intrinsicStringSpan,
    intrinsicUntracked,
    intrinsicUntrackedRead,
    intrinsicAny,
    intrinsicRead,
    intrinsicSpan,
    intrinsicSelf,
} from "../../tree/intrinsic.js";
import {
    Parameter,
    type Convention,
    conventionChange,
    conventionOwn,
    conventionPlace,
    conventionRead,
    CountName,
    TextName,
    TruthName,
    originChange,
    originRead,
    type OriginName,
    SignatureInput,
    VariableName,
    Associated,
    Type,
} from "../../tree/type.js";
import { type ExpressionId, invoke0, reference, typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

// The forms of a type of the program: what `Link` knows them by.
const formValue: uint32 = 0;
const formRead: uint32 = 1;
const formChange: uint32 = 2;

export function runtime1(link: mut<Link>, name: RuntimeName, first: Id<Type>): Id<Type> {
    const binding = link.runtime(name);
    return link.typeOf1(binding, first);
}

// The type of a variable that knows whether an owned value is in it.
export function keepType(link: mut<Link>, type: TypeId, inside: Id<Type>): Id<Type> {
    const arm = onlyArm(link.program, type);
    if (arm === null || !link.layout.releasing.requiresPlan(type)) {
        return runtime1(link, runtimeKeep, inside);
    }
    const payload = armType(link, arm);
    return runtime1(link, runtimeKeepMaybe, payload);
}

// The type of a variable that is empty on some ways: one that knows whether something is in it, or one for which the plan knows it.
export function storeType(link: mut<Link>, inside: Id<Type>, keeps: boolean): Id<Type> {
    return runtime1(link, keeps ? runtimeKeep : runtimeSpace, inside);
}

// The origin of a loan: the wildcard, and in a struct its parameter.
export function origin(link: mut<Link>, change: boolean): Id<Type> {
    if (link.inside) {
        return link.plain(change ? originChange : originRead);
    }
    return link.plain(change ? intrinsicChange : intrinsicRead);
}

// Check the native type, including the arguments of a container or loan.
export function wildcard(link: Link, type: Id<Type>): boolean {
    return usesOrigin(link, type, false) || usesOrigin(link, type, true);
}

export function usesOrigin(link: Link, type: Id<Type>, change: boolean): boolean {
    const row = link.tree.types.at(type);
    const name = row.name;
    if (is<Intrinsic>(name) && name.name === (change ? intrinsicChange.name : intrinsicRead.name)) {
        return true;
    }
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (usesOrigin(link, link.tree.types.item(row.inputs, i), change)) {
            return true;
        }
    }
    return false;
}

// The type with other origins. Mojo also infers whether a pointer changes its value, so a pointer for a change keeps its own.
// A struct with several loans for change keeps the erased origin that it was made with.
function withInferred(link: mut<Link>, type: Id<Type>, infer: boolean): Id<Type> {
    const name = link.tree.types.at(type).name;
    const from = link.tree.types.at(type).inputs;
    if (is<Intrinsic>(name) && from.count === 0) {
        if (!infer) {
            return name.name === intrinsicAny.name ? link.plain(intrinsicRead) : type;
        }
        return name.name === intrinsicRead.name || name.name === intrinsicChange.name ? link.plain(intrinsicAny) : type;
    }
    const fixed = is<Intrinsic>(name) || (is<Id<Binding>>(name) && link.tree.erasesChanges(name));
    let inputs = new IdList<Type>();
    let changed = false;
    for (let i: uint32 = 0; i < from.count; i += 1) {
        const old = link.tree.types.item(from, i);
        const keeps = fixed && usesOrigin(link, old, true) && link.tree.types.at(old).inputs.count === 0;
        const next = keeps ? old : withInferred(link, old, infer);
        changed = changed || !next.same(old);
        inputs.append(next);
    }
    if (!changed) {
        return type;
    }
    // A view of a union has one origin for each alternative. The others follow the first one only if it is named.
    for (let i: uint32 = 1; infer && is<Id<Binding>>(name) && i < link.tree.viewOrigins(name); i += 1) {
        inputs.append(link.plain(intrinsicAny));
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(name, run));
}

// The type with the origins of the record that it was read from.
export function readFrom(link: mut<Link>, type: Id<Type>, read: Id<Type> | null, change: Id<Type> | null): Id<Type> {
    const row = link.tree.types.at(type);
    const name = row.name;
    const from = row.inputs;
    if (is<Intrinsic>(name) && from.count === 0) {
        const known = name.name === intrinsicRead.name ? read : name.name === intrinsicChange.name ? change : null;
        return known ?? type;
    }
    let inputs = new IdList<Type>();
    let changed = false;
    for (let i: uint32 = 0; i < from.count; i += 1) {
        const old = link.tree.types.item(from, i);
        const next = readFrom(link, old, read, change);
        changed = changed || !next.same(old);
        inputs.append(next);
    }
    if (!changed) {
        return type;
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(name, run));
}

// The type with an open origin for change in place of the parameter of the struct.
export function openChange(link: mut<Link>, type: Id<Type>): Id<Type> {
    const row = link.tree.types.at(type);
    const name = row.name;
    if (is<OriginName>(name) && name.name === originChange.name) {
        return link.plain(intrinsicAny);
    }
    const from = row.inputs;
    let inputs = new IdList<Type>();
    for (let i: uint32 = 0; i < from.count; i += 1) {
        const old = link.tree.types.item(from, i);
        const next = openChange(link, old);
        inputs.append(next);
    }
    const run = link.tree.types.run(inputs);
    return from.count === 0 ? type : link.tree.types.add(new Type(name, run));
}

// List[Pointer[T, _]]: the caller supplies the origins of an input.
export function openInput(link: mut<Link>, type: Id<Type>): Id<Type> {
    return wildcard(link, type) ? withInferred(link, type, true) : type;
}

// Ticket[_](value): Mojo takes an argument that has origins of its own from the input.
export function inferredObject(link: mut<Link>, type: Id<Type>): Id<Type> {
    const name = link.tree.types.at(type).name;
    const from = link.tree.types.at(type).inputs;
    let inputs = new IdList<Type>();
    let changed = false;
    for (let i: uint32 = 0; i < from.count; i += 1) {
        const old = link.tree.types.item(from, i);
        const next = inferredArgument(link, old);
        inputs.append(next);
        changed = changed || !next.same(old);
    }
    if (!changed) {
        return type;
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(name, run));
}

export function inferredArgument(link: mut<Link>, type: Id<Type>): Id<Type> {
    return link.tree.types.at(type).inputs.count !== 0 && findsOrigin(link, type) ? link.plain(intrinsicAny) : type;
}

function findsOrigin(link: Link, type: Id<Type>): boolean {
    const row = link.tree.types.at(type);
    const name = row.name;
    if (
        is<Intrinsic>(name) &&
        (name.name === intrinsicAny.name || name.name === intrinsicRead.name || name.name === intrinsicChange.name)
    ) {
        return true;
    }
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (findsOrigin(link, link.tree.types.item(row.inputs, i))) {
            return true;
        }
    }
    return false;
}

// Whether a variable of the type needs the exact origins. Mojo converts only the origin of a pointer or a span by itself.
export function exactOrigins(link: mut<Link>, type: Id<Type>): boolean {
    const row = link.tree.types.at(type);
    const name = row.name;
    if (is<Intrinsic>(name) && (name.name === intrinsicPointer.name || name.name === intrinsicStringSpan.name)) {
        if (row.inputs.count < 2) {
            return false;
        }
        const target = link.tree.types.item(row.inputs, 0);
        return exactOrigins(link, target);
    }
    return !openInput(link, type).same(type);
}

// A stored native function has one closed signature.
export function closedInput(link: mut<Link>, type: Id<Type>): Id<Type> {
    return withInferred(link, type, false);
}

export function pointerTo(link: mut<Link>, target: Id<Type>, change: boolean): Id<Type> {
    const from = origin(link, change);
    return link.typeOf2(intrinsicPointer, target, from);
}

// The address of an object in a block of its own. Its release is written, so Mojo has no lifetime to follow.
export function objectPointer(link: mut<Link>): Id<Type> {
    const nothing = link.plain(intrinsicNoneType);
    const from = link.plain(intrinsicUntrackedRead);
    return link.typeOf2(intrinsicPointer, nothing, from);
}

// Whether the struct has a parameter for loans for reading, or for change.
export function readsLoans(link: Link, type: TypeId): boolean {
    return link.layout.reads(type);
}

export function changesLoans(link: Link, type: TypeId): boolean {
    return link.layout.changes(type);
}

// Whether the struct itself has the parameter. The arguments of a generic class bring their own origins.
export function ownReads(link: Link, type: TypeId): boolean {
    return genericClass(link.program, type)
        ? link.names.families.generics.reads(link.program, type)
        : link.layout.reads(type);
}

export function ownChanges(link: Link, type: TypeId): boolean {
    return genericClass(link.program, type)
        ? link.names.families.generics.changes(link.program, type)
        : link.layout.changes(type);
}

// The stored form of a field. In the struct of its class it has the parameters of the class.
export function fieldType(link: mut<Link>, type: TypeId, position: uint32): Id<Type> {
    const field: Field = fieldAt(link.program, type, position);
    const scope = link.variables;
    const owner = link.genericOwner;
    if (scope !== null && owner !== null && genericClass(link.program, type)) {
        const generics: borrow<Generics> = link.names.families.generics;
        const extra = generics.extra(link.program, type, position);
        if (extra !== null) {
            const index = generics.count(link.program, type) + extra;
            const binding = link.tree.typeParameters.at(link.tree.typeParameters.item(scope, index)).binding;
            return link.plain(new VariableName(binding, true));
        }
    }
    const declared = openField(link.program, link.names.families.source, type, position);
    return declaredContent(link, declared, field.type, field.content);
}

function argumentType(link: mut<Link>, source: TypeId | null, type: TypeId): Id<Type> {
    if (!link.program.types.kind(type).same(kindStaticValue)) {
        return declaredType(link, source, type);
    }
    const value = link.program.types.staticValue(type);
    if (is<string>(value)) {
        return link.plain(new TextName(value, null));
    }
    const truth = value.booleanValue();
    if (truth !== null) {
        return link.plain(new TruthName(truth));
    }
    const count = nativeCount(link.program, type);
    if (count === null) {
        throw new Error("Mojo has no parameter for this static argument yet");
    }
    return link.plain(new CountName(count));
}

// Separate the fields that cannot share a tuple transfer.
export function separatePart(link: Link, type: TypeId, position: uint32): boolean {
    const field: Field = fieldAt(link.program, type, position);
    if (!field.content.owned()) {
        return field.content.mutable();
    }
    // One struct gives up its fields in the same way for every argument.
    if (link.names.families.applied(type)) {
        const declared = openField(link.program, link.names.families.source, type, position);
        if (declared !== null && link.names.families.generics.owns(link.program, declared)) {
            return true;
        }
    }
    return link.layout.changes(field.type) || link.layout.releasing.requiresPlan(field.type);
}

export function separateParts(link: Link, type: TypeId): boolean {
    const count = fieldRun(link.program, type).count;
    let found = false;
    for (let i: uint32 = 0; i < count; i += 1) {
        if (separatePart(link, type, i)) {
            if (found) {
                return true;
            }
            found = true;
        }
    }
    return false;
}

function structType(link: mut<Link>, type: TypeId): Id<Type> {
    if (link.names.families.applied(type)) {
        return specialized(link, null, type);
    }
    const binding = link.struct(type);
    let inputs = new IdList<Type>();
    return withOrigins(link, binding, type, inputs);
}

// Both the owner and its companion take the arguments of this occurrence.
export function unionInputs(link: mut<Link>, type: TypeId, source: TypeId | null): IdList<Type> {
    let inputs = new IdList<Type>();
    if (!link.names.families.applied(type)) {
        return move(inputs);
    }
    const count = link.names.families.shapeCount(type);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (link.names.families.variable(type, null, i) === null) {
            continue;
        }
        const actual = link.names.families.shapeArgument(type, type, i);
        const declared = source === null ? null : link.names.families.shapeArgument(type, source, i);
        inputs.append(declaredType(link, declared, actual));
    }
    return move(inputs);
}

export function payloadType(link: mut<Link>, union: TypeId, arm: TypeId): Id<Type> {
    const owner = link.genericOwner;
    if (owner === null || !owner.same(union)) {
        return valueType(link, arm);
    }
    const family = link.names.families.source.union(union);
    const source = family === null ? null : link.names.families.source.arm(family.pattern, arm);
    if (source === null) {
        throw new Error("Missing the open payload of a shared union");
    }
    return declaredType(link, source, arm);
}

export function loanRecord(link: Link, type: TypeId): boolean {
    return (
        !link.inDevice() &&
        (readsLoans(link, type) || changesLoans(link, type)) &&
        link.program.classLayout(type) !== null
    );
}

// How many origins a view of the union carries.
export function viewOrigins(link: Link, union: TypeId): uint32 {
    const type = link.names.families.groups.layout(union);
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
        const arm = link.program.types.member(type, i);
        if (!absence(link.program, arm) && !loanForm(link.program, arm, false).whole) {
            count += 1;
        }
    }
    return count;
}

export function inferredView(link: mut<Link>, type: TypeId, source: TypeId | null): Id<Type> {
    const name = link.names.structs.at(type).readName;
    if (name === null) {
        throw new Error("An inferred union loan needs a read companion");
    }
    const binding = link.companion(type, name);
    const inputs = unionInputs(link, type, source);
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(binding, run));
}

// The type of a record with loans, whose origins Mojo infers.
export function inferredType(link: mut<Link>, source: TypeId | null, type: TypeId): Id<Type> {
    if (!loanRecord(link, type)) {
        return declaredType(link, source, type);
    }
    if (link.layout.erasesChanges(type)) {
        // Resolver[_, MutUnsafeAnyOrigin]
        const closed = declaredType(link, source, type);
        return openInput(link, closed);
    }
    if (source !== null && link.program.types.at(source).open) {
        if (parameterIndex(link, source) !== null) {
            return declaredType(link, source, type);
        }
    }
    if (foreignClassName(link.program, type) !== null) {
        return libraryType(link, source, type, true);
    }
    if (link.names.families.applied(type)) {
        const closed = specialized(link, source, type);
        return openInput(link, closed);
    }
    const binding = link.struct(type);
    return link.plain(binding);
}

function specialized(link: mut<Link>, source: TypeId | null, type: TypeId): Id<Type> {
    const binding = link.struct(type);
    if (shaped(link.program, type)) {
        let argumentsList = unionInputs(link, type, source);
        return withOrigins(link, binding, type, argumentsList);
    }
    let inputs = new IdList<Type>();
    for (let i: uint32 = 0; i < link.program.types.argumentCount(type); i += 1) {
        if (link.names.families.variable(type, null, i) === null) {
            continue;
        }
        const actual = link.program.types.argument(type, i);
        const declared = source === null ? null : link.program.types.argument(source, i);
        inputs.append(argumentType(link, declared, actual));
    }
    const extras: uint32 = genericClass(link.program, type)
        ? link.names.families.generics.extraCount(link.program, type)
        : 0;
    for (let i: uint32 = 0; i < extras; i += 1) {
        const position = link.names.families.generics.extraField(link.program, type, i);
        const field: Field = fieldAt(link.program, type, position);
        inputs.append(contentType(link, field.type, field.content));
    }
    return withOrigins(link, binding, type, inputs);
}

export function receiverType(link: mut<Link>, type: TypeId): Id<Type> {
    const variables = link.variables;
    if (variables === null) {
        return valueType(link, type);
    }
    const binding = link.struct(type);
    let inputs = new IdList<Type>();
    for (let i: uint32 = 0; i < variables.count; i += 1) {
        const variable = link.tree.typeParameters.at(link.tree.typeParameters.item(variables, i)).binding;
        inputs.append(link.plain(new VariableName(variable, true)));
    }
    return withOrigins(link, binding, type, inputs);
}

// ReadOf[K, o]
export function readLoan(link: mut<Link>, value: Id<Type>, from: Id<Type> | null): Id<Type> {
    const name = link.runtime(runtimeReadof);
    const shown = from === null ? origin(link, false) : from;
    return link.typeOf2(name, value, shown);
}

function projected(link: mut<Link>, source: TypeId): Id<Type> | null {
    const contract = link.genericContract;
    if (contract !== null) {
        const row = rowAt(link.names.families.contracts.traits, contract);
        for (let i: uint32 = 0; i < rowCount(row.associated); i += 1) {
            const field = rowAt(row.associated, i);
            if (field.source.same(source)) {
                const name = link.names.spelling.type(field.name);
                const self = link.plain(intrinsicSelf);
                return link.plain(new Associated(self, name));
            }
        }
        return null;
    }
    const id = link.genericRoutine;
    const scope = link.variables;
    if (id === null || scope === null) {
        return null;
    }
    const shape = link.program.types.at(source).shape;
    if (!is<Variable>(shape) || shape.asked) {
        return null;
    }
    const position = variablePosition(link, source, link.genericOwner);
    if (position === null) {
        return null;
    }
    const first = link.names.families.groups.routine(id);
    const field = link.names.families.contracts.association(first, position);
    if (field === null || !field.source.same(source)) {
        return null;
    }
    const index = link.names.families.variable(link.genericOwner, id, field.receiver);
    if (index === null) {
        throw new Error("A projected argument needs an independent receiver");
    }
    const binding = link.tree.typeParameters.at(link.tree.typeParameters.item(scope, index)).binding;
    const name = link.names.spelling.type(field.name);
    const owner = link.plain(new VariableName(binding, false));
    return link.plain(new Associated(owner, name));
}

export function declaredType(link: mut<Link>, source: TypeId | null, type: TypeId): Id<Type> {
    const scope = link.variables;
    if ((scope === null && link.genericContract === null) || source === null || !link.program.types.at(source).open) {
        return valueType(link, type);
    }
    const projection = projected(link, source);
    if (projection !== null) {
        return projection;
    }
    const index = parameterIndex(link, source);
    if (index !== null && scope !== null) {
        const binding = link.tree.typeParameters.at(link.tree.typeParameters.item(scope, index)).binding;
        const member = link.genericOwner !== null && link.genericRoutine === null;
        return link.plain(new VariableName(binding, member));
    }
    const arm = onlyArm(link.program, source);
    if (arm !== null) {
        const actual = onlyArm(link.program, type);
        if (actual === null) {
            throw new Error("Missing optional substitution");
        }
        const inside = declaredType(link, arm, actual);
        const held = link.layout.boxes.has(actual) ? runtime1(link, runtimeBox, inside) : inside;
        return link.typeOf1(intrinsicOptional, held);
    }
    if (link.program.types.kind(source).same(kindList)) {
        const inner = link.program.types.argument(source, 0);
        const actual = link.program.types.argument(type, 0);
        const element = declaredType(link, inner, actual);
        return link.typeOf1(intrinsicList, element);
    }
    const open = link.program.types.carrier(source);
    const carrier = link.program.types.carrier(type);
    if (open !== null && carrier !== null) {
        const element = declaredType(link, open.element, carrier.element);
        return carrierType(link, carrier, element);
    }
    if (link.names.families.applied(type)) {
        return specialized(link, source, type);
    }
    if (foreignClassName(link.program, type) !== null) {
        return libraryType(link, source, type, false);
    }
    return valueType(link, type);
}

export function declaredContent(link: mut<Link>, source: TypeId | null, type: TypeId, content: PassingMode): Id<Type> {
    return boundContent(link, source, type, content, null);
}

export function boundContent(
    link: mut<Link>,
    source: TypeId | null,
    type: TypeId,
    content: PassingMode,
    from: Id<Type> | null,
): Id<Type> {
    if (
        (link.variables === null && link.genericContract === null) ||
        source === null ||
        !link.program.types.at(source).open
    ) {
        return from === null || content.owned()
            ? contentType(link, type, content)
            : lent(link, type, content.mutable(), from);
    }
    const shown = onlyArm(link.program, source) ?? source;
    if (content.read() && parameterType(link, shown)) {
        const inside = onlyArm(link.program, type) ?? type;
        const value = declaredType(link, shown, inside);
        const loan = readLoan(link, value, from);
        return shown.same(source) ? loan : link.typeOf1(intrinsicOptional, loan);
    }
    if (content.read() && spanArm(link, type) && parameterIndex(link, source) === null) {
        return from === null || content.owned()
            ? contentType(link, type, content)
            : lent(link, type, content.mutable(), from);
    }
    const form = loanForm(link.program, type, content.mutable());
    if (!content.owned() && form.same(loanMaybe)) {
        const arm = onlyArm(link.program, source);
        const actual = onlyArm(link.program, type);
        if (arm === null || actual === null) {
            throw new Error("Missing optional loan substitution");
        }
        if (spanArm(link, actual)) {
            return from === null ? loanType(link, type, false) : lent(link, type, false, from);
        }
        const inside = boundContent(link, arm, actual, content, from);
        return link.typeOf1(intrinsicOptional, inside);
    }
    const value = declaredType(link, source, type);
    if (content.owned() || form.same(loanValue)) {
        return value;
    }
    return from === null ? pointerTo(link, value, content.mutable()) : link.typeOf2(intrinsicPointer, value, from);
}

export function declaredInput(
    link: mut<Link>,
    source: TypeId | null,
    type: TypeId,
    content: PassingMode,
): SignatureInput {
    if (
        (link.variables === null && link.genericContract === null) ||
        source === null ||
        !link.program.types.at(source).open
    ) {
        return inputForm(link, type, content);
    }
    const maybe = content.read() && loanForm(link.program, type, false).same(loanMaybe);
    if (maybe || cellInput(link, type, content)) {
        const form = declaredContent(link, source, type, content);
        return new SignatureInput(maybe && !link.inDevice() ? conventionOwn : conventionRead, openInput(link, form));
    }
    const declared = declaredType(link, source, type);
    const value = openInput(link, declared);
    if (content.owned()) {
        return new SignatureInput(conventionOwn, value);
    }
    const place = link.layout.loans.keeps(type) && !loanForm(link.program, type, content.mutable()).whole;
    return new SignatureInput(content.mutable() ? conventionChange : place ? conventionPlace : conventionRead, value);
}

// §32.3.1. Generated wrappers have the same parameters as the payload.
function withOrigins(link: mut<Link>, binding: Id<Binding>, type: TypeId, inputs: mut<IdList<Type>>): Id<Type> {
    if (ownReads(link, type)) {
        inputs.append(origin(link, false));
    }
    if (ownChanges(link, type)) {
        inputs.append(origin(link, true));
        if (link.layout.erasesChanges(type)) {
            link.tree.markErased(binding);
        }
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(binding, run));
}

// The type of a value of the program where it is stored.
export function valueType(link: mut<Link>, type: TypeId): Id<Type> {
    if (link.inDevice()) {
        const projected = link.gpu.forms.lookup(type.position, 0);
        if (projected !== null) {
            return new Id<Type>(projected);
        }
    }
    const known = link.knownType(type, formValue);
    if (known !== null) {
        return known;
    }
    const result = made(link, type);
    link.setType(type, formValue, result);
    return result;
}

// The type of an arm where a union stores it.
export function armType(link: mut<Link>, arm: TypeId): Id<Type> {
    const inside = valueType(link, arm);
    return link.layout.boxes.has(arm) ? runtime1(link, runtimeBox, inside) : inside;
}

// §13. Only a payload with a source end needs an owner for lost delivery.
export function workerResult(link: mut<Link>, type: TypeId): Id<Type> {
    const value = valueType(link, type);
    return link.layout.releasing.requiresPlan(type) ? runtime1(link, runtimeReturned, value) : value;
}

// A struct of a native library: Allocation[Counts, Self.T]. An input leaves the origins to Mojo, because its caller supplies
// them.
function libraryType(link: mut<Link>, source: TypeId | null, type: TypeId, infer: boolean): Id<Type> {
    const layout: borrow<ClassLayout | null> = link.program.classLayout(type);
    if (rawPointer(layout)) {
        const element = link.program.types.argument(type, 0);
        const open = source === null ? null : link.program.types.argument(source, 0);
        const target = declaredType(link, open, element);
        const from = link.plain(intrinsicUntracked);
        return link.typeOf2(intrinsicPointer, target, from);
    }
    const struct = link.names.functions.type(type.position);
    const binding = link.namedLibrary(struct.module, struct.name, type);
    let inputs = new IdList<Type>();
    const count = link.program.types.argumentCount(type);
    for (let position: uint32 = 0; position < count; position += 1) {
        const argument = link.program.types.argument(type, position);
        const size = nativeCount(link.program, argument);
        const open = source === null ? null : link.program.types.argument(source, position);
        inputs.append(size === null ? declaredType(link, open, argument) : link.plain(new CountName(size)));
    }
    const origins = new NativeOrigins(link.program, type);
    if (origins.reads && !infer) {
        inputs.append(origin(link, false));
    }
    if (origins.changes && !infer) {
        inputs.append(origin(link, true));
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(binding, run));
}

function made(link: mut<Link>, type: TypeId): Id<Type> {
    const carrier = link.program.types.carrier(type);
    if (carrier !== null) {
        const element = valueType(link, carrier.element);
        return carrierType(link, carrier, element);
    }
    const name = typeName(link.program, type);
    if (name !== null) {
        return is<RuntimeName>(name) ? link.runtimeType(name) : link.plain(name);
    }
    const arm = onlyArm(link.program, type);
    if (arm !== null) {
        const inside = armType(link, arm);
        return link.typeOf1(intrinsicOptional, inside);
    }
    if (ownStruct(link.program, type)) {
        return structType(link, type);
    }
    if (foreignClassName(link.program, type) !== null) {
        return libraryType(link, null, type, false);
    }
    const kind = link.program.types.kind(type);
    return container(link, type, kind);
}

function container(link: mut<Link>, type: TypeId, kind: Kind): Id<Type> {
    if (kind.same(kindCallable) || kind.same(kindInterface)) {
        return structType(link, type);
    }
    if (kind.same(kindSequence)) {
        const binding = link.struct(type);
        return link.plain(binding);
    }
    if (kind.same(kindArray)) {
        return arrayType(link, type);
    }
    const first = link.program.types.argument(type, 0);
    const inside = valueType(link, first);
    if (kind.same(kindList)) {
        return link.typeOf1(intrinsicList, inside);
    }
    return resource(link, kind, inside);
}

function arrayType(link: mut<Link>, type: TypeId): Id<Type> {
    const element = link.program.types.argument(type, 0);
    const size = link.program.types.size(link.program.types.extent(type));
    if (size === null) {
        throw new Error("An array without a number of elements");
    }
    const count = link.plain(new CountName(size));
    // Mojo refuses a struct with an array of itself, also if the array has no element.
    const itself = size === 0 && link.layout.releasing.group(type) !== null;
    const inside = itself ? link.plain(intrinsicNoneType) : valueType(link, element);
    return link.typeOf2(intrinsicArray, inside, count);
}

function resource(link: mut<Link>, kind: Kind, inside: Id<Type>): Id<Type> {
    if (kind.same(kindTask)) {
        return runtime1(link, runtimeTask, inside);
    }
    if (kind.same(kindAsyncSequence)) {
        return runtime1(link, runtimeAsyncSequence, inside);
    }
    throw new Error("A type without a form in Mojo");
}

// The type of a loan everywhere except in an input.
export function spanArm(link: Link, type: TypeId): boolean {
    return !link.inDevice() && link.program.types.kind(type).same(kindString);
}

export function loanType(link: mut<Link>, type: TypeId, change: boolean): Id<Type> {
    // A device pointer targets the projected value. Do not share its type with a loan from the host.
    if (link.inDevice() && link.gpu.forms.lookup(type.position, 0) !== null) {
        return lent(link, type, change, null);
    }
    const known = link.knownType(type, change ? formChange : formRead);
    if (known !== null) {
        return known;
    }
    const result = lent(link, type, change, null);
    link.setType(type, change ? formChange : formRead, result);
    return result;
}

export function lent(link: mut<Link>, type: TypeId, change: boolean, bound: Id<Type> | null): Id<Type> {
    const form = loanForm(link.program, type, change);
    if (form.same(loanValue)) {
        return valueType(link, type);
    }
    const from = bound === null ? origin(link, change) : bound;
    if (!change && spanArm(link, type)) {
        return link.typeOf1(intrinsicStringSpan, from);
    }
    if (form.same(loanView)) {
        const item = link.program.types.argument(type, 0);
        const element = valueType(link, item);
        return link.typeOf2(intrinsicSpan, element, from);
    }
    const arm = onlyArm(link.program, type);
    if (form.same(loanMaybe) && arm !== null) {
        const inside = bound === null ? loanType(link, arm, false) : lent(link, arm, false, bound);
        return link.typeOf1(intrinsicOptional, inside);
    }
    if (form.same(loanUnion) || form.same(loanWide)) {
        const name = link.names.structs.at(type).readName;
        if (name !== null && !link.inDevice()) {
            const binding = link.companion(type, name);
            const count = viewOrigins(link, type);
            link.tree.markView(binding, count);
            let inputs = unionInputs(link, type, null);
            inputs.append(from);
            if (changesLoans(link, type)) {
                inputs.append(origin(link, true));
            }
            const run = link.tree.types.run(inputs);
            return link.tree.types.add(new Type(binding, run));
        }
    }
    const target = valueType(link, type);
    return link.typeOf2(intrinsicPointer, target, from);
}

// The type of what is in a slot, a field, a capture or a result.
export function contentType(link: mut<Link>, type: TypeId, content: PassingMode): Id<Type> {
    if (content.owned() || (link.inDevice() && link.gpu.registerRead(type, content))) {
        return valueType(link, type);
    }
    return loanType(link, type, content.mutable());
}

// How an input is passed.
// The same shared delivery set determines both the signature and its arguments.
export function directBody(link: Link, call: Invocation): uint32 | null {
    if (!is<Host>(call.domain)) {
        return null;
    }
    const target: borrow<Target> = call.target;
    if (is<Id<InstanceKey>>(target)) {
        return link.layout.bodies.instance(target);
    }
    return is<Id<ClosureKey>>(target) ? link.layout.bodies.closure(target) : null;
}
export function wholeResult(link: Link, body: uint32 | null, type: TypeId, mode: PassingMode): boolean {
    if (body === null || !mode.read()) {
        return false;
    }
    return wholeUnion(link, type, link.layout.selected.unions.result(body));
}
export function resultPointer(link: mut<Link>, type: TypeId): Id<Type> {
    const target = valueType(link, type);
    return pointerTo(link, target, false);
}
// One definition serves all applications of a routine, so that an input takes a whole union only if each of them gets one.
export function wholeInput(link: Link, type: TypeId, body: uint32, position: uint32): boolean {
    let at: uint32 | null = link.names.families.first(body);
    while (at !== null) {
        if (!wholeUnion(link, type, link.layout.selected.unions.input(at, position))) {
            return false;
        }
        at = link.names.families.next(at);
    }
    return true;
}
export function wholeUnion(link: Link, type: TypeId, supply: UnionSupply | null): boolean {
    if (
        supply === null ||
        supply.unknown ||
        supply.lent ||
        supply.narrower ||
        !(supply.whole || supply.moved || supply.copied) ||
        link.inDevice() ||
        !link.program.types.kind(type).same(kindUnion)
    ) {
        return false;
    }
    const form = loanForm(link.program, type, false);
    return (form.same(loanUnion) || form.same(loanWide)) && link.names.structs.at(type).readName !== null;
}

// An interface value comes by its bits, so that a loan of it has the origin that the value carries.
export function interfaceLoan(link: Link, type: TypeId, mode: PassingMode): boolean {
    return !mode.owned() && dispatched(link.program.types.kind(type)) && readsLoans(link, type);
}

export function inputForm(link: mut<Link>, type: TypeId, content: PassingMode): SignatureInput {
    if (content.owned()) {
        const stored = valueType(link, type);
        return new SignatureInput(conventionOwn, openInput(link, stored));
    }
    if (link.inDevice() && link.gpu.registerRead(type, content)) {
        return new SignatureInput(conventionRead, valueType(link, type));
    }
    const change = content.mutable();
    const form = loanForm(link.program, type, change);
    if (form.whole || cellInput(link, type, content)) {
        // §30.4.1. A copy of the view is a read. Its referent stays with the caller. An optional loan that stayed
        // in the caller would count as used until the last use of an erased origin.
        const given =
            !change &&
            !link.inDevice() &&
            (form.same(loanMaybe) ||
                ((form.same(loanUnion) || form.same(loanWide)) && link.names.structs.at(type).readName !== null));
        const loan = loanType(link, type, change);
        return new SignatureInput(given ? conventionOwn : conventionRead, openInput(link, loan));
    }
    let convention: Convention = change ? conventionChange : conventionRead;
    if (!change && link.layout.loans.keeps(type)) {
        convention = conventionPlace;
    }
    const stored = valueType(link, type);
    return new SignatureInput(convention, openInput(link, stored));
}

export function loopInput(link: mut<Link>): SignatureInput {
    const executor = link.layout.selected.facts.driver.executor;
    if (executor === null) {
        throw new Error("A selected executor loan needs its closed type");
    }
    return new SignatureInput(conventionRead, valueType(link, executor));
}

// Null for a function that gives nothing.
export function resultType(link: mut<Link>, type: TypeId, owned: boolean, change: boolean): Id<Type> | null {
    if (link.program.types.kind(type).same(kindVoid)) {
        return null;
    }
    return owned ? valueType(link, type) : loanType(link, type, change);
}

// The input that names one of several constructors.
export function whichType(link: mut<Link>, number: uint32): Id<Type> {
    const count = link.plain(new CountName(number));
    return runtime1(link, runtimeWhich, count);
}

// The loop of the thread as an input.
export function loopParameter(link: mut<Link>, inputs: mut<IdList<Parameter>>): ExpressionId {
    const binding = link.tree.bindings.add(temporary("executor", 2));
    const form = loopInput(link);
    inputs.append(link.tree.parameters.add(new Parameter(form.convention, binding, form.type)));
    return reference(link.tree, binding);
}

// The frame protocols keep the same arity for an empty input and an executor loan.
export function frameInput(link: mut<Link>, loan: boolean): SignatureInput {
    if (loan) {
        return loopInput(link);
    }
    return new SignatureInput(conventionRead, link.plain(intrinsicNoneType));
}

export function frameArgument(link: mut<Link>, loop: ExpressionId | null, loan: boolean): ExpressionId {
    if (!loan) {
        const type = link.plain(intrinsicNoneType);
        const empty = typeValue(link.tree, type);
        return invoke0(link.tree, empty);
    }
    if (loop === null) {
        throw new Error("A demanding frame needs its selected executor");
    }
    return loop;
}

export function closeLoan(link: Link, body: uint32): boolean {
    const result = link.layout.result(link.program, body);
    const inside = link.program.types.argument(result, 0);
    return link.layout.looped(body) || link.layout.releaseLooped(inside);
}

export function frameParameter(link: mut<Link>, inputs: mut<IdList<Parameter>>, loan: boolean): ExpressionId {
    // A protocol's keyword is part of its signature even for the empty argument.
    const binding = link.tree.bindings.add(new Binding("loop"));
    const form = frameInput(link, loan);
    inputs.append(link.tree.parameters.add(new Parameter(form.convention, binding, form.type)));
    return reference(link.tree, binding);
}

// The type of the frame of a body as everything outside of it writes it: load_frame, or load_frame[ImmUnsafeAnyOrigin].
export function frameType(link: mut<Link>, body: uint32): Id<Type> {
    const position = link.names.frames.number(body, null) - 1;
    return frameTypeAt(link, position);
}

export function frameTypeAt(link: mut<Link>, position: uint32): Id<Type> {
    const binding = link.frameAt(position);
    return placedType(link, position, binding, false);
}

function placedType(link: mut<Link>, position: uint32, binding: Id<Binding>, unopened: boolean): Id<Type> {
    const body = link.names.frames.row(position).body;
    let inputs = new IdList<Type>();
    if (link.names.frames.origins.reading(body, unopened)) {
        const reads = origin(link, false);
        inputs.append(reads);
    }
    if (link.names.frames.origins.changing(body, unopened)) {
        const changes = origin(link, true);
        inputs.append(changes);
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(binding, run));
}

export function cellInput(link: Link, type: TypeId, content: PassingMode): boolean {
    return (
        !content.owned() &&
        !content.mutable() &&
        link.layout.loans.cell(type) &&
        !loanForm(link.program, type, false).whole &&
        !(link.inDevice() && link.gpu.registerRead(type, content))
    );
}
