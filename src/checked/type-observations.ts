import { legacyIsTemplate } from "../syntax/legacy.js";
import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { ThreadCapability, TransferCapability, ArgumentAccess, OriginShape, ResultAccess } from "../platform/vocabulary.js";
import { type TypeKind, typeName } from "../types/type-names.js";
import { issueCredential } from "../platform/identity.js";
import type { ResultMode } from "../types/origins.js";
import type { NumericBits } from "../platform/bits.js";
import type { Bodies } from "../check/body-data.js";
import type { Headers } from "../signatures/headers.js";
import { sendable, shareable, type TransferCapability as Transfer } from "../names/standard.js";
import { type TypeId } from "../base/ids.js";
import { Error, type borrow, type owned, type uint32 } from "../platform/core.js";
import { type PassingMode } from "../types/type-rows.js";
import type { Types } from "../types/formation.js";
import type { ProgramData } from "./data.js";
import type { DeclarationRef, EntryRef, TypeRef } from "./references.js";

function transferName(value: Transfer): TransferCapability {
    return value.implicit() ? "ImplicitlyCopyable" : value.moveOnly() ? "Movable" : "Copyable";
}

export function argumentAccess(mode: PassingMode): ArgumentAccess {
    if (mode.read()) return "ReadArgument";
    if (mode.mutable()) return "MutArgument";
    if (mode.owned()) return "OwnedArgument";
    throw new Error("Unknown argument access");
}

export function resultAccess(mode: ResultMode): ResultAccess {
    if (mode.value()) return "Value";
    if (mode.read()) return "Read";
    if (mode.mutable()) return "Mut";
    throw new Error("Unknown result mode");
}

function staticBits(types: Types, id: TypeId): NumericBits {
    const value = types.staticValue(id);
    if (!value.kind.numeric()) throw new Error("Not a static integer");
    return value.bits;
}

class CheckedTypeFields {
    readonly data: borrow<ProgramData>;
    readonly id: TypeId;

    constructor(data: ProgramData, id: owned<TypeId>) {
        this.data = data;
        this.id = id;
    }
}

export class CheckedType {
    private readonly slot: PrivateRecord<CheckedTypeFields>;

    constructor(data: ProgramData, id: owned<TypeId>) {
        this.slot = storeRecord("CheckedType", new CheckedTypeFields(data, id));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    kind(): TypeKind {
        const view = readRecord(this, this.slot, "CheckedType");
        return typeName(view.data.headers.types().kind(view.id));
    }

    fieldCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.bindings.fieldCount(view.data.headers.types().nominalOwner(view.id));
    }

    fieldAt(position: owned<uint32>): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const owner = view.data.headers.types().nominalOwner(view.id);
        return issueCredential(view.data.refs.declaration, view.data.bindings.fieldAt(owner, position).position);
    }

    fieldType(position: owned<uint32>): TypeRef | null {
        const view = readRecord(this, this.slot, "CheckedType");
        const headers: borrow<Headers> = view.data.headers;
        const owner = headers.types().nominalOwner(view.id);
        const field = view.data.bindings.fieldAt(owner, position);
        const type = headers.component(view.data.bindings, view.id, field);
        return type === null ? null : issueCredential(view.data.refs.type, type.position);
    }

    requiresFinish(): boolean {
        const view = readRecord(this, this.slot, "CheckedType");
        const headers: borrow<Headers> = view.data.headers;
        return headers.requiresFinish(headers.types().nominalOwner(view.id));
    }

    dropHook(): DeclarationRef | null {
        const view = readRecord(this, this.slot, "CheckedType");
        const headers: borrow<Headers> = view.data.headers;
        const hook = headers.dropHook(headers.types().nominalOwner(view.id));
        return hook === null ? null : issueCredential(view.data.refs.declaration, hook.position);
    }

    dropEntry(): EntryRef | null {
        const view = readRecord(this, this.slot, "CheckedType");
        const types = view.data.headers.types();
        const hook = view.data.headers.dropHook(types.nominalOwner(view.id));
        if (hook === null || types.open(view.id)) return null;
        const bodies: borrow<Bodies> = view.data.bodies;
        let entry = bodies.entryFor(hook);
        if (legacyIsTemplate(view.data.bindings.syntax(), hook.position)) {
            const key = types.sequence(null, view.id);
            entry = key === null ? null : bodies.instanceEntry(hook, key);
        }
        return entry === null ? null : issueCredential(view.data.refs.entry, entry.position);
    }

    nominalCapability(): TransferCapability {
        const view = readRecord(this, this.slot, "CheckedType");
        return transferName(view.data.headers.types().nominalCapability(view.id));
    }

    requiresThreadCapability(requirement: ThreadCapability): boolean {
        const view = readRecord(this, this.slot, "CheckedType");
        const types = view.data.headers.types();
        const variable = types.variable(view.id);
        return types.bounds.threadBound(variable.declaration, variable.position, requirement === "Sendable" ? sendable : shareable);
    }

    variableCapability(): TransferCapability | null {
        const view = readRecord(this, this.slot, "CheckedType");
        const types = view.data.headers.types();
        const variable = types.variable(view.id);
        const capability = types.bounds.transferBound(variable.declaration, variable.position);
        return capability === null ? null : transferName(capability);
    }

    staticDomain(): TypeRef | null {
        const view = readRecord(this, this.slot, "CheckedType");
        const domain = view.data.headers.types().staticDomain(view.id);
        return domain === null ? null : issueCredential(view.data.refs.type, domain.position);
    }

    staticBoolean(): boolean {
        const view = readRecord(this, this.slot, "CheckedType");
        const value = view.data.headers.types().staticValue(view.id).booleanValue();
        if (value === null) throw new Error("Not a static boolean");
        return value;
    }

    staticLow(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return staticBits(view.data.headers.types(), view.id).low;
    }
    staticHigh(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return staticBits(view.data.headers.types(), view.id).high;
    }

    constructorArity(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().constructorArity(view.id);
    }

    constructorDeclaration(): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const owner = view.data.headers.types().constructorInfo(view.id).declaration;
        return issueCredential(view.data.refs.declaration, owner.position);
    }

    applicationHead(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const head = view.data.headers.types().applicationHead(view.id);
        return issueCredential(view.data.refs.type, head.position);
    }

    selfOwner(): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const owner = view.data.headers.types().selfOwner(view.id);
        return issueCredential(view.data.refs.declaration, owner.position);
    }

    nominalDeclaration(): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const owner = view.data.headers.types().nominalOwner(view.id);
        return issueCredential(view.data.refs.declaration, owner.position);
    }

    typeArgumentCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().argumentCount(view.id);
    }

    typeArgument(position: owned<uint32>): TypeRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const type = view.data.headers.types().argument(view.id, position);
        return issueCredential(view.data.refs.type, type.position);
    }

    variableOwner(): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const variable = view.data.headers.types().variable(view.id);
        return issueCredential(view.data.refs.declaration, variable.declaration.position);
    }

    variablePosition(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().variable(view.id).position;
    }

    parameterCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().parameterCount(view.id);
    }

    parameterAccess(position: uint32): ArgumentAccess {
        const view = readRecord(this, this.slot, "CheckedType");
        return argumentAccess(view.data.headers.types().parameterAccess(view.id, position));
    }

    parameterType(position: owned<uint32>): TypeRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const parameter = view.data.headers.types().parameterType(view.id, position);
        return issueCredential(view.data.refs.type, parameter.position);
    }

    alternativeCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().alternativeCount(view.id);
    }

    alternative(position: owned<uint32>): TypeRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const type = view.data.headers.types().alternative(view.id, position);
        return issueCredential(view.data.refs.type, type.position);
    }

    resultAccess(): ResultAccess {
        const view = readRecord(this, this.slot, "CheckedType");
        return resultAccess(view.data.headers.types().resultBinding(view.id).access);
    }

    originCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().resultBinding(view.id).count();
    }

    originAccess(position: uint32): ResultAccess {
        const view = readRecord(this, this.slot, "CheckedType");
        return resultAccess(view.data.headers.types().resultBinding(view.id).at(position).access);
    }

    originShape(position: uint32): OriginShape {
        const view = readRecord(this, this.slot, "CheckedType");
        const extent = view.data.headers.types().resultBinding(view.id).at(position).shape;
        if (extent.leaf()) return "Leaf";
        if (extent.common()) return "Common";
        if (extent.subtree()) return "Subtree";
        throw new Error("Unknown origin extent");
    }

    originInputDepth(position: uint32): uint32 | null {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().resultBinding(view.id).at(position).inputDepth;
    }

    originCarried(position: uint32): boolean {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().resultBinding(view.id).at(position).carried;
    }

    originParameter(position: uint32): uint32 | null {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().resultBinding(view.id).at(position).parameter;
    }

    originFieldCount(position: uint32): uint32 {
        const view = readRecord(this, this.slot, "CheckedType");
        return view.data.headers.types().resultBinding(view.id).at(position).fieldCount();
    }

    originField(position: owned<uint32>, depth: owned<uint32>): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const binding = view.data.headers.types().resultBinding(view.id);
        return issueCredential(view.data.refs.declaration, binding.field(position, depth).position);
    }

    resultType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedType");
        const result = view.data.headers.types().resultType(view.id);
        return issueCredential(view.data.refs.type, result.position);
    }
}
