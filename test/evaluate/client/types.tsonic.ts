import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import type { InstanceKey } from "../../../src/core/storage/key.js";
import type { Declaration } from "../../../src/names/declarations/declaration.js";
import { domainFloat16, domainBFloat16, domainFloat32, domainFloat64, domainInt16, domainInt32, domainInt64, domainInt8, domainUInt16, domainUInt32, domainUInt64, domainUInt8,
    type NumericDomain } from "../../../src/names/declarations/standard.js";
import { ArmPart, ClassForm, ClassLayout, Cleanup, ElementsPart, Field, FieldDeclaration, FieldPart, PayloadPart } from "../../../src/core/storage/layout.js";
import { Kind, kindAbsence, kindAtomic, kindBoolean, kindError, kindIndex, kindArray, kindGuard, kindInterface, kindList, kindMap, kindMutex, kindNominal,
    kindSequence, kindShared, kindString, kindTask, kindVoid, kindWeak } from "../../../src/types/domains/domains.js";
import { leafOrigin, mutableMode, Provider, readMode, ResultBinding, type ResultBindingId } from "../../../src/types/rows/origins.js";
import type { LoanStep } from "../../../src/types/domains/steps.js";
import type { TypeId, TypeRow } from "../../../src/types/rows/type-rows.js";
import { NumericBits } from "../../../src/platform/bits.js";
import { Scalar } from "../../../src/types/domains/value.js";
import { Error, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { type Builder, origin, passing, typeAt } from "./builder.tsonic.js";

// Types.
function plain(builder: mut<Builder>, kind: Kind): uint32 { return builder.types.primitive(kind).position; }
export function domain(name: string): NumericDomain {
    if (name === "int8") return domainInt8;
    if (name === "int16") return domainInt16;
    if (name === "int32") return domainInt32;
    if (name === "int64") return domainInt64;
    if (name === "uint8") return domainUInt8;
    if (name === "uint16") return domainUInt16;
    if (name === "uint32") return domainUInt32;
    if (name === "uint64") return domainUInt64;
    if (name === "float16") return domainFloat16;
    if (name === "bfloat16") return domainBFloat16;
    if (name === "float32") return domainFloat32;
    if (name === "float64") return domainFloat64;
    throw new Error("Unknown type");
}
export function numeric(builder: mut<Builder>, name: string): uint32 { return plain(builder, new Kind(domain(name))); }
export function truth(builder: mut<Builder>): uint32 { return plain(builder, kindBoolean); }
export function text(builder: mut<Builder>): uint32 { return plain(builder, kindString); }
export function absence(builder: mut<Builder>): uint32 { return plain(builder, kindAbsence); }
export function nothing(builder: mut<Builder>): uint32 { return plain(builder, kindVoid); }

export function typeItem(builder: mut<Builder>, type: uint32): void { builder.typeList.append(typeAt(type)); }
export function parameter(builder: mut<Builder>, type: uint32, mode: uint32): void {
    builder.parameters.append(typeAt(type), passing(mode));
}

export function union(builder: mut<Builder>): uint32 {
    const type = builder.types.sortedUnion(builder.typeList);
    builder.typeList.clear();
    return type.position;
}

export function array(builder: mut<Builder>, element: uint32, length: uint32): uint32 {
    const size = builder.types.constant(Scalar.number(domainUInt32, new NumericBits(0, 0, 0, length)));
    let actuals = new IdList<TypeRow>();
    actuals.append(typeAt(element));
    actuals.append(size);
    return builder.types.library(kindArray, actuals).position;
}

export function mapType(builder: mut<Builder>, key: uint32, value: uint32): uint32 {
    let actuals = new IdList<TypeRow>();
    actuals.append(typeAt(key));
    actuals.append(typeAt(value));
    return builder.types.library(kindMap, actuals).position;
}

export function listType(builder: mut<Builder>, element: uint32): uint32 { return resource(builder, kindList, element); }

function resource(builder: mut<Builder>, kind: Kind, payload: uint32): uint32 {
    let actuals = new IdList<TypeRow>();
    actuals.append(typeAt(payload));
    return builder.types.library(kind, actuals).position;
}

export function shared(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindShared, payload); }
export function weak(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindWeak, payload); }
export function atomic(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindAtomic, payload); }
export function mutex(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindMutex, payload); }
export function guard(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindGuard, payload); }
export function task(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindTask, payload); }
export function sequence(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindSequence, payload); }
export function failure(builder: mut<Builder>): uint32 { return builder.types.library(kindError, new IdList<TypeRow>()).position; }

// A loan as the result comes from the first input.
function resultBinding(builder: mut<Builder>, mode: uint32): ResultBindingId {
    if (mode === 2) return builder.types.ownedBinding();
    const access = mode === 1 ? mutableMode : readMode;
    let binding = new ResultBinding(access);
    binding.append(0, new IdList<LoanStep>(), new Provider(0, false, null, null), access, leafOrigin);
    return builder.types.internBinding(move(binding));
}

export function callable(builder: mut<Builder>, result: uint32, mode: uint32): uint32 {
    const binding = resultBinding(builder, mode);
    const type = builder.types.callable(builder.parameters, typeAt(result), binding);
    builder.parameters.clear();
    return type.position;
}

export function declared(builder: mut<Builder>, kind: Kind): TypeId {
    const declaration = new Id<Declaration>(builder.declarations);
    builder.declarations += 1;
    const none = new IdList<TypeRow>();
    return builder.types.nominal(declaration, none, kind);
}

export function index(builder: mut<Builder>, length: uint32): uint32 {
    const size = builder.types.constant(Scalar.number(domainUInt32, new NumericBits(0, 0, 0, length)));
    let actuals = new IdList<TypeRow>();
    actuals.append(size);
    return builder.types.library(kindIndex, actuals).position;
}

export function view(builder: mut<Builder>): uint32 { return declared(builder, kindInterface).position; }

export function field(builder: mut<Builder>, name: string, type: uint32, mode: uint32): void {
    const declaration = new FieldDeclaration(origin(), false, false);
    builder.fields.append(builder.rows.fields.add(new Field(declaration, name, typeAt(type), passing(mode))));
}

export function record(builder: mut<Builder>, name: string): uint32 {
    const type = declared(builder, kindNominal);
    layoutOf(builder, type, name);
    return type.position;
}

// A class whose fields follow.
export function declaredClass(builder: mut<Builder>): uint32 { return declared(builder, kindNominal).position; }
export function classFields(builder: mut<Builder>, type: uint32, name: string): void { layoutOf(builder, typeAt(type), name); }
function layoutOf(builder: mut<Builder>, type: TypeId, name: string): void {
    const fields = builder.rows.pool.run(builder.fields);
    builder.fields.clear();
    builder.rows.addClass(new ClassLayout(origin(), type, name, new ClassForm(builder.reference, null, builder.reference, null), fields));
}

export function fieldPart(builder: mut<Builder>, position: uint32, type: uint32): void {
    builder.parts.append(builder.rows.parts.add(new FieldPart(position, typeAt(type))));
}

// `hook` is one more than the position of a function, or zero.
export function armPart(builder: mut<Builder>, type: uint32): void { builder.parts.append(builder.rows.parts.add(new ArmPart(typeAt(type)))); }
export function elementsPart(builder: mut<Builder>, type: uint32): void { builder.parts.append(builder.rows.parts.add(new ElementsPart(typeAt(type)))); }
export function payloadPart(builder: mut<Builder>, type: uint32): void { builder.parts.append(builder.rows.parts.add(new PayloadPart(typeAt(type)))); }
export function cleanup(builder: mut<Builder>, type: uint32, hook: uint32): void {
    const parts = builder.rows.pool.run(builder.parts);
    builder.parts.clear();
    builder.rows.addCleanup(new Cleanup(typeAt(type), hook === 0 ? null : new Id<InstanceKey>(hook - 1), parts));
}
