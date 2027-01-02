import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { appendRow, rowAt, rowCount } from "../../platform/list.js";
import type { Types } from "../../types/formation/formation.js";
import { kindAbsence, kindNominal, kindRefined, kindUnion, kindVariable } from "../../types/domains/domains.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Call, EvaluationTarget, openTarget } from "../../core/operations/call.js";
import { ClosureKey, type InstanceId, type InstanceKey } from "../../core/storage/key.js";
import type { OperationRow } from "../../core/operations/operation.js";
import { Begin } from "../../core/operations/build.js";
import { isResult } from "../../core/storage/slot.js";
import type { Body } from "../../core/bodies/body.js";
import {
    Application,
    asyncSequenceForm,
    type BodyForm,
    Closure,
    ClosureSite,
    constructorForm,
    Instance,
    ordinaryForm,
    sequenceForm,
    taskForm,
    terminalForm,
} from "../../core/bodies/function.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { CallSignature, Definition, Input } from "../../core/storage/signature.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type Declaration, spelling, type DeclarationId } from "../../names/declarations/declaration.js";
import { codeName } from "../../names/declarations/language.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { CallableHeader, ClassHeader } from "../../signatures/types/publication.js";
import type { ModuleKey } from "../../source/project.js";
import type { Arrows } from "../../lowering/expressions/closures.js";
import { ComputedFunction, TypeAlias } from "../../syntax/nodes/declaration.js";
import { Identifier } from "../../syntax/nodes/production.js";
import type { FunctionModifier } from "../../syntax/tokens/modifier.js";
import { BaseSet, PassingMode, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import type { Selected } from "../../typing/rows/targets.js";
import { constructedType, selectedKey } from "../projection/applications.js";
import { External, Overload } from "../rows/boundary.js";
import { declarationForm, externalId } from "./layouts.js";
import type { ProgramRows } from "../rows/program.js";

// The form of a function or of an arrow.
export function formOf(modifier: FunctionModifier | null): BodyForm {
    if (modifier === null) {
        return ordinaryForm;
    }
    if (!modifier.yields()) {
        return taskForm;
    }
    return modifier.waits() ? asyncSequenceForm : sequenceForm;
}

// Nothing in the program is open. A body that runs while the compiler runs can have a `code`.
export function settled(body: Body, early: boolean): void {
    for (let i: uint32 = 0; i < body.rows.operations.count(); i += 1) {
        const row = body.rows.operations.at(new Id<OperationRow>(i)).operation;
        const target = is<Call>(row) ? openTarget(row.target) : null;
        if (target === null) {
            continue;
        }
        if (!early || !is<EvaluationTarget>(target) || !target.made) {
            throw new Error("Open target in a closed body");
        }
    }
}

// The construction slot is fixed by the first Begin, including when
// other expressions in the constructor also build temporary objects.
function construction(body: Body, owner: TypeId): BodyForm {
    if (body.root.count === 0) {
        throw new Error("Missing constructor entry");
    }
    const row = body.row(body.operation(body.root, 0)).operation;
    if (!is<Begin>(row)) {
        throw new Error("Constructor must begin its receiver");
    }
    const slot = body.slot(row.result);
    if (!isResult(slot) || !row.type.same(owner) || !slot.type.same(owner) || !slot.content.owned()) {
        throw new Error("Constructor receiver disagrees with the applied owner");
    }
    return constructorForm(row.result);
}

// The body has the receiver before the written inputs and gives the constructed value.
function signature(headers: Headers, type: TypeId, body: Body, form: BodyForm, rows: mut<ProgramRows>): CallSignature {
    const types = headers.types();
    const count = body.inputs.count;
    let inputs = new IdList<Input>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const input = body.rows.slots.at(body.rows.pool.at(body.inputs, i));
        inputs.append(rows.inputs.add(new Input(input.type, input.content)));
    }
    // A delayed body produces a payload. Its call returns the producer.
    const given = form.waits || form.yields ? null : body.result;
    const result = given === null ? types.resultType(type) : given.type;
    const mode = given === null ? new PassingMode(types.resultBinding(type).access) : given.content;
    const parameters = types.parameterCount(type);
    if (count !== parameters && count !== parameters + 1) {
        throw new Error("Signature disagrees with lowered input count");
    }
    const receiver = count !== parameters;
    return new CallSignature(rows.pool.run(inputs), receiver, result, mode, types.resultBindingId(type));
}

export function definition(bindings: Bindings, id: DeclarationId): Definition {
    const syntax = bindings.syntax();
    const site = bindings.definition(id);
    const module = new Id<ModuleKey>(syntax.moduleOf(syntax.fileOf(site).position));
    // A pattern of a module has no name. Only its evaluation comes here. Nor does the function of a text.
    const name = bindings.isPattern(id)
        ? ""
        : is<ComputedFunction>(syntax.production(site))
          ? codeName
          : spelling(syntax, bindings.nameNode(id));
    return new Definition(new Origin(site, roleWritten), module, name);
}

function applicationOf(headers: Headers, key: InstanceKey, rows: mut<ProgramRows>): Application {
    let actuals = new IdList<TypeRow>();
    for (let slot: uint32 = 0; slot < key.actuals.count; slot += 1) {
        actuals.append(headers.types().argument(key.actuals, slot));
    }
    return new Application(key.owner, rows.pool.run(actuals));
}

export function publish(
    bindings: Bindings,
    headers: Headers,
    target: Selected,
    code: owned<Verified>,
    rows: mut<ProgramRows>,
): void {
    const source = definition(bindings, target.declaration);
    const owner = constructedType(target);
    const form =
        owner !== null
            ? construction(code.body, owner)
            : bindings.hasFinishDecorator(target.declaration)
              ? terminalForm
              : formOf(target.header.suspension);
    const contract = signature(headers, target.header.signature, code.body, form, rows);
    const application = applicationOf(headers, selectedKey(target, null), rows);
    rows.instances.append(new Instance(source, application, form, contract, move(code)));
}

export function copyDefinition(bindings: Bindings, headers: Headers, key: InstanceKey, origin: Origin): Definition {
    const owner = key.owner;
    if (owner === null) {
        throw new Error("Missing copy owner");
    }
    const types = headers.types();
    const syntax = bindings.syntax();
    if (types.kind(owner).same(kindRefined)) {
        const marker = types.calculations.origin(owner);
        const alias = marker === null ? null : bindings.ownerOf(marker);
        if (alias !== null && is<TypeAlias>(syntax.production(bindings.definition(alias)))) {
            const source = definition(bindings, alias);
            return new Definition(origin, source.module, source.name);
        }
    }
    const node = types.kind(owner).same(kindNominal) ? bindings.definition(types.nominalOwner(owner)) : origin.node;
    const module = new Id<ModuleKey>(syntax.moduleOf(syntax.fileOf(node).position));
    return new Definition(origin, module, "");
}

export function publishCopy(
    source: Definition,
    headers: Headers,
    header: CallableHeader,
    code: owned<Verified>,
    rows: mut<ProgramRows>,
): void {
    const contract = signature(headers, header.signature, code.body, ordinaryForm, rows);
    const types = headers.types();
    if (types.kind(header.bodyResult).same(kindNominal)) {
        const owner = types.nominalOwner(header.bodyResult);
        rows.fieldCopies.insert(owner.position, 0, 1);
    }
    const application = new Application(header.bodyResult, rows.pool.run(new IdList<TypeRow>()));
    rows.instances.append(new Instance(source, application, ordinaryForm, contract, move(code)));
}

// The captures are not inputs of the signature. They belong to the value.
export function publishClosure(headers: Headers, arrows: Arrows, code: owned<Verified>, rows: mut<ProgramRows>): void {
    const id = new Id<ClosureKey>(rows.closures.count());
    const row = arrows.at(id);
    const form = formOf(row.suspension);
    const contract = signature(headers, row.type, code.body, form, rows);
    // The arrows follow their function.
    const owner = new Id<InstanceKey>(rows.instances.count() - 1);
    rows.closures.append(
        new Closure(owner, new ClosureSite(new Origin(row.node, roleWritten), row.type), form, contract, move(code)),
    );
}

// A declaration without a body, including an interface requirement.
export function declaredSignature(
    headers: Headers,
    type: TypeId,
    owner: TypeId | null,
    access: PassingMode | null,
    rows: mut<ProgramRows>,
): CallSignature {
    const types = headers.types();
    let inputs = new IdList<Input>();
    if (access !== null && owner !== null) {
        inputs.append(rows.inputs.add(new Input(owner, access)));
    }
    for (let i: uint32 = 0; i < types.parameterCount(type); i += 1) {
        inputs.append(rows.inputs.add(new Input(types.parameterType(type, i), types.parameterAccess(type, i))));
    }
    const mode = new PassingMode(types.resultBinding(type).access);
    const result = access === null && owner !== null ? owner : types.resultType(type);
    return new CallSignature(
        rows.pool.run(inputs),
        access !== null && owner !== null,
        result,
        mode,
        types.resultBindingId(type),
    );
}

// A nominal type has a declaration identity even when it needs no storage layout.
export function publishClassForms(bindings: Bindings, headers: Headers, rows: mut<ProgramRows>): void {
    for (let i: uint32 = 0; i < bindings.count(); i += 1) {
        const id = new Id<Declaration>(i);
        const header = headers.at(id);
        if (is<ClassHeader>(header)) {
            declarationForm(bindings, id, header, rows);
        }
    }
}

// Only the declaring signature can say what a native operation knows about its values.
function payload(types: Types, type: TypeId): TypeId {
    if (types.kind(type).same(kindUnion) && types.alternativeCount(type) === 2) {
        const left = types.alternative(type, 0);
        const right = types.alternative(type, 1);
        if (types.kind(left).same(kindAbsence)) {
            return right;
        }
        if (types.kind(right).same(kindAbsence)) {
            return left;
        }
    }
    return type;
}

function carries(types: Types, formal: TypeId, parameter: TypeId): boolean {
    const type = payload(types, formal);
    if (type.same(parameter)) {
        return true;
    }
    if (types.kind(type).same(kindNominal)) {
        for (let i: uint32 = 0; i < types.argumentCount(type); i += 1) {
            if (types.argument(type, i).same(parameter)) {
                return true;
            }
        }
    }
    return false;
}

// A result needs a source of the very same parameter in the declaration.
function opaqueParameter(types: Types, type: TypeId, signature: TypeId | null, receiver: TypeId | null): boolean {
    if (!types.kind(type).same(kindVariable)) {
        return false;
    }
    // A base condition permits observation but never supplies a value of the parameter.
    const facts = types.bounds.conditions(type);
    for (let i: uint32 = 0; i < rowCount(facts); i += 1) {
        if (!is<BaseSet>(types.at(rowAt(facts, i).predicate).shape)) {
            return false;
        }
    }
    if (signature === null || (receiver !== null && carries(types, receiver, type))) {
        return true;
    }
    for (let i: uint32 = 0; i < types.parameterCount(signature); i += 1) {
        if (carries(types, types.parameterType(signature, i), type)) {
            return true;
        }
    }
    return false;
}

function transport(headers: Headers, formal: TypeId, signature: TypeId | null, receiver: TypeId | null): boolean {
    const types = headers.types();
    const type = payload(types, formal);
    if (types.kind(type).same(kindVariable)) {
        return opaqueParameter(types, type, signature, receiver);
    }
    if (!types.kind(type).same(kindNominal) || types.argumentCount(type) === 0) {
        return false;
    }
    const owner = headers.at(types.nominalOwner(type));
    if (!is<ClassHeader>(owner) || owner.rule === null || owner.fields !== 0) {
        return false;
    }
    for (let i: uint32 = 0; i < types.argumentCount(type); i += 1) {
        if (!opaqueParameter(types, types.argument(type, i), signature, receiver)) {
            return false;
        }
    }
    return true;
}

function opaquePositions(
    headers: Headers,
    key: InstanceKey,
    parent: DeclarationId | null,
    contract: CallSignature,
): Uint32Vector {
    const count = contract.inputs.count;
    let opaque = zeros(count + 1);
    const original = headers.at(key.declaration());
    if (!is<CallableHeader>(original)) {
        return move(opaque);
    }
    const types = headers.types();
    const signature = original.signature;
    const offset: uint32 = contract.receiver ? 1 : 0;
    if (types.parameterCount(signature) + offset !== count) {
        return move(opaque);
    }
    let receiver: TypeId | null = null;
    let result = types.resultType(signature);
    if (key.owner !== null) {
        if (parent === null) {
            return move(opaque);
        }
        const owner = headers.at(parent);
        if (!is<ClassHeader>(owner)) {
            return move(opaque);
        }
        if (contract.receiver) {
            receiver = owner.type;
            if (transport(headers, owner.type, null, null)) {
                opaque.replace(0, 1);
            }
        } else {
            // A constructor returns the container. Only a delivery of the element requires a source.
            result = owner.type;
        }
    }
    for (let i: uint32 = offset; i < count; i += 1) {
        if (transport(headers, types.parameterType(signature, i - offset), null, null)) {
            opaque.replace(i, 1);
        }
    }
    const constructs = key.owner !== null && !contract.receiver;
    if (transport(headers, result, constructs ? null : signature, receiver)) {
        opaque.replace(count, 1);
    }
    return move(opaque);
}

export function publishExternal(
    bindings: Bindings,
    headers: Headers,
    target: Selected,
    deviceBody: InstanceId | null,
    rows: mut<ProgramRows>,
): void {
    const key = selectedKey(target, null);
    const header = target.header;
    if (header.external === null) {
        throw new Error("Missing contract of an external operation");
    }
    const contract = declaredSignature(headers, header.signature, key.owner, header.receiver, rows);
    const original = headers.rules(header.external);
    const rules = original.linked(externalId(bindings, key.declaration()) ?? original.id);
    const application = applicationOf(headers, key, rows);
    const declaringClass = bindings.parent(key.declaration());
    rows.nativeArguments(headers.types(), key.declaration(), key.actuals);
    const opaque = opaquePositions(headers, key, declaringClass, contract);
    let overload = new Overload(declaringClass, bindings.overloadPosition(key.declaration()), deviceBody, move(opaque));
    const declared = headers.at(key.declaration());
    if (is<CallableHeader>(declared)) {
        overload.pattern = declared.signature;
    }
    const syntax = bindings.syntax();
    const site = bindings.definition(key.declaration());
    const count = headers.types().parameterCount(header.signature);
    for (let i: uint32 = 0; i < count; i += 1) {
        const name = syntax.child(bindings.inputNode(site, i), 0);
        const identifier = syntax.production(name);
        appendRow<string | null>(overload.names, is<Identifier>(identifier) ? syntax.spelling(name, identifier) : null);
    }
    rows.externals.append(
        new External(definition(bindings, key.declaration()), move(overload), application, contract, move(rules)),
    );
}
