import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { BindingRef } from "@core/bodies/structure";
import type { Field } from "@core/storage/layout";
import type { ImplicitlyCopyable } from "@platform/core";
import { appendRow, createList, rowAt, rowCount } from "@platform/list";
import { LentField } from "@program/loans/place";
import { attrAlign } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import {
    AsyncSequence,
    type Result,
    type SelectedBody,
    SequenceBody,
    type Storage,
    Task,
} from "@program/targets/control/bodies";
import type { WrittenDefinition } from "@program/targets/needs/supply";
import type { UnionSupply } from "@program/targets/publication/select";
import { fieldSuppliers, type FieldSuppliers } from "@program/targets/selection/loan-suppliers";
import { kindCallable, kindInterface, kindSlice, kindString } from "@types/domains/domains";
import type { ResultBinding } from "@types/rows/origins";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { Type, unionLoanType } from "../tree/type.js";
import { fieldRun, identity, ownStruct, scalarName, scalarWidth } from "./class.js";
import { separate, type Shapes } from "./size.js";
import { absence, nullablePayload, tagged } from "./union.js";

// Shared prepares a scalar read independently unless its result can
// refer to the parameter. Result origins number parameters after this.
export function scalarInput(type: Type, origins: ResultBinding, receiver: boolean, input: uint32): boolean {
    if (!type.scalar || (receiver && input === 0)) {
        return false;
    }
    const position: uint32 = receiver ? input - 1 : input;
    for (let i: uint32 = 0; i < origins.count(); i += 1) {
        const source = origins.at(i).parameter;
        if (source !== null && source === position) {
            return false;
        }
    }
    return true;
}

export function loan(program: Program, id: TypeId, read: boolean): boolean {
    return read && tagged(program, id) && nullablePayload(program, id) === null;
}

// A borrowed binding already identifies its payload. Returning an address
// to the temporary descriptor would outlive the callee's activation.
export function carried(program: Program, type: TypeId, read: boolean): boolean {
    const kind = program.types.kind(type);
    return (
        kind.same(kindSlice) ||
        (read &&
            (kind.same(kindCallable) ||
                kind.same(kindInterface) ||
                scalarName(kind) !== null ||
                nullablePayload(program, type) !== null))
    );
}

export function wholeUnion(supply: UnionSupply | null): boolean {
    return (
        supply !== null &&
        supply.whole &&
        !supply.moved &&
        !supply.copied &&
        !supply.lent &&
        !supply.narrower &&
        !supply.unknown
    );
}

// Binding facts include locals and results. Only a read input can use a
// temporary whose lifetime ends with the invocation.
export function unionInput(shapes: Shapes, body: SelectedBody, id: BindingRef): boolean {
    const definition = shapes.table.routines.definition(body.number);
    const supply = definition.union(id);
    if (wholeUnion(supply)) {
        return true;
    }
    if (
        supply === null ||
        supply.lent ||
        supply.unknown ||
        supply.escapes ||
        !(supply.whole || supply.copied || supply.moved || supply.narrower)
    ) {
        return false;
    }
    const input = body.binding(id);
    if (
        retainedLoan(definition, input.storage) ||
        input.storage.escapes ||
        is<SequenceBody | AsyncSequence>(body.form) ||
        (is<Task>(body.form) && body.canSuspend)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        if (rowAt(body.signature.parameters, i).position === id.position) {
            const position: uint32 = body.signature.receiver === null ? i : i + 1;
            return !supply.narrower || smallSources(shapes, definition.narrowerSources(position));
        }
    }
    return false;
}

function smallSources(shapes: Shapes, sources: IdList<TypeRow>): boolean {
    const program: borrow<Program> = shapes.program;
    for (let i: uint32 = 0; i < sources.count(); i += 1) {
        const source = sources.at(i);
        // The generic struct of Small<T> does not copy an alternative with a T inside, so a loan of it stays a loan.
        if (shapes.table.generics.form(source) !== null) {
            const pattern = shapes.table.generics.pattern(source);
            for (let k: uint32 = 0; k < program.types.memberCount(pattern); k += 1) {
                if (program.types.at(program.types.member(pattern, k)).open) {
                    return false;
                }
            }
        }
        for (let k: uint32 = 0; k < program.types.memberCount(source); k += 1) {
            const arm = program.types.member(source, k);
            if (!absence(program, arm) && !smallArm(shapes, shapes.table.loanCells, arm)) {
                return false;
            }
        }
    }
    return sources.count() !== 0;
}

class Stride implements ImplicitlyCopyable {
    readonly type: TypeId;
    next: uint32;
    bytes: uint32;
    alignment: uint32;

    constructor(type: TypeId) {
        this.type = type;
        this.next = 0;
        this.bytes = 0;
        this.alignment = 1;
    }
}

function roundedBytes(bytes: uint32, alignment: uint32): uint32 {
    return ((bytes + alignment - 1) / alignment) * alignment;
}

// Align each field within its product, then round the product for the
// enclosing field. Stop before a large extent or an opaque representation.
function smallArm(shapes: Shapes, cells: Set<uint32>, type: TypeId): boolean {
    const program: borrow<Program> = shapes.program;
    let stack: Stride[] = [new Stride(type)];
    while (stack.len() !== 0) {
        const at = stack.len() - 1;
        const part = stack[at];
        if (part.bytes > 16) {
            return false;
        }
        const id = part.type;
        const kind = program.types.kind(id);
        let bytes: uint32 = part.bytes;
        let align: uint32 = part.alignment;
        const packed = program.packed(id);
        if (scalarName(kind) !== null) {
            bytes = scalarWidth(kind);
            align = bytes;
        } else if (kind.same(kindString)) {
            bytes = 16;
            align = 8;
        } else if (identity(program, id) || separate(shapes, id)) {
            bytes = 8;
            align = 8;
        } else if (packed !== null) {
            const size = packed.size();
            if (size === null || !size.fits(32) || size.word3 > 16) {
                return false;
            }
            bytes = size.word3;
            align = packed.alignment();
        } else {
            if (!ownStruct(program, id) || program.types.carrier(id) !== null) {
                return false;
            }
            const fields = fieldRun(program, id);
            if (part.next === 0 && (fields.count > 16 || customAlignment(shapes, id))) {
                return false;
            }
            if (part.next < fields.count) {
                const field = program.at(fields, part.next);
                const row = program.field(field);
                if (!row.content.owned() || cells.contains(field.position)) {
                    return false;
                }
                stack[at].next += 1;
                stack.push(new Stride(row.type));
                continue;
            }
            bytes = bytes === 0 ? 1 : roundedBytes(bytes, align);
        }
        stack.pop();
        if (at === 0) {
            return bytes <= 16;
        }
        const parent = stack[at - 1];
        stack[at - 1].bytes = roundedBytes(parent.bytes, align) + bytes;
        if (align > parent.alignment) {
            stack[at - 1].alignment = align;
        }
    }
    return false;
}

function customAlignment(shapes: Shapes, id: TypeId): boolean {
    const source = shapes.program.classLayout(id);
    if (source === null) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(shapes.selected.facts.attributes); i += 1) {
        const request = shapes.program.attributes.at(rowAt(shapes.selected.facts.attributes, i));
        const marker = request.core;
        if (marker !== null && marker.same(attrAlign) && source.origin.node.same(request.subject.node)) {
            return true;
        }
    }
    return false;
}

// `whole` tells that the body lends the union itself, not a loan of one alternative.
export function selectedResult(definition: WrittenDefinition, type: Type, result: Result, whole: boolean): Type {
    const stored = definition.storedLoan(result) || definition.interfaceLoan(result);
    if (type.union && result.mode.read() && whole) {
        let value = type;
        value.address = true;
        if (!stored) {
            value.refReturn = "ref readonly ";
        }
        return value;
    }
    return resultType(type, result.mode.read(), result.mode.owned(), stored);
}

// A loan of a union with its own descriptor keeps what it is a loan of.
export function unionLoan(type: Type): Type {
    let result = unionLoanType();
    result.product = type.union ? type.product : null;
    result.byType = type.variant;
    result.term = type.term;
    result.scope = type.scope;
    return result;
}

// A binding is a loan itself, so it is a value, and so is an optional one.
export function bindingLoan(type: Type): boolean {
    return !type.argument && (type.binding || type.optionalBinding);
}

export function lendsOptional(type: Type): boolean {
    return type.optional && !type.argument && !bindingLoan(type);
}

// A read loan of `T | null` is a reference to the T, or no reference.
export function optionalLoan(type: Type): Type {
    let result = new Type(type.viewItem);
    result.term = type.term;
    result.scope = type.scope;
    result.interior = type.interior;
    result.lentOptional = true;
    result.nestedOptional = type.nestedOptional;
    return result;
}

export function resultType(type: Type, read: boolean, ownedResult: boolean, descriptor: boolean): Type {
    if (read && type.union) {
        return unionLoan(type);
    }
    if (read && lendsOptional(type)) {
        let place = optionalLoan(type);
        place.address = true;
        place.refReturn = descriptor ? "" : "ref readonly ";
        return place;
    }
    let result = type;
    result.writableView = type.view && !read;
    result.borrowed = read && bindingLoan(type);
    // The one body returns a number behind its type parameter as the loan that it stored.
    const number = type.scalar && !(type.argument && descriptor);
    result.address = !(read && (number || type.nullable())) && !result.borrowed && !type.view && !ownedResult;
    if (result.address && !descriptor) {
        result.refReturn = read && !type.interior ? "ref readonly " : "ref ";
    }
    return result;
}

export function copiedInput(body: SelectedBody, input: uint32): boolean {
    for (let i: uint32 = 0; i < rowCount(body.signature.homes); i += 1) {
        if (rowAt(body.signature.homes, i).input.position === input) {
            return true;
        }
    }
    return false;
}

export function retainedLoan(definition: WrittenDefinition, storage: Storage): boolean {
    return definition.storedLoan(storage) || definition.interfaceLoan(storage) || storage.captured || storage.suspended;
}

export function storedInput(shapes: Shapes, body: SelectedBody, id: BindingRef, type: Type): boolean {
    if (copiedInput(body, id.position)) {
        return false;
    }
    const definition = shapes.table.routines.definition(body.number);
    const input = body.binding(id);
    const activation = is<SequenceBody | AsyncSequence>(body.form) || (is<Task>(body.form) && body.canSuspend);
    const storage: borrow<Storage> = input.storage;
    if (input.mode.read() && type.union) {
        const supply = definition.union(id);
        return wholeUnion(supply) && (retainedLoan(definition, storage) || activation);
    }
    return (
        !input.mode.owned() &&
        (retainedLoan(definition, storage) || activation) &&
        !type.view &&
        !(
            input.mode.read() &&
            ((type.scalar && !storage.addressRequired && !storage.escapes) ||
                type.nullable() ||
                type.borrowed ||
                type.binding ||
                type.optionalBinding ||
                type.unionLoan)
        )
    );
}

// Cells are private implementation storage. A native, packed or published
// class has a layout determined elsewhere.
function ordinary(shapes: Shapes, owner: TypeId): boolean {
    const program: borrow<Program> = shapes.program;
    const row = program.classLayout(owner);
    return (
        row !== null &&
        row.form.external === null &&
        row.form.category === null &&
        !row.form.device &&
        !row.form.reference &&
        program.packed(owner) === null &&
        !shapes.selected.facts.outside.crosses(owner) &&
        !separate(shapes, owner)
    );
}

function backed(shapes: Shapes, target: Field, sources: FieldSuppliers): boolean {
    if (sources.unresolved || sources.projected || rowCount(sources.whole) === 0) {
        return false;
    }
    const program: borrow<Program> = shapes.program;
    for (let i: uint32 = 0; i < rowCount(sources.whole); i += 1) {
        const origin = rowAt(sources.whole, i);
        if (
            !is<LentField>(origin) ||
            !ordinary(shapes, origin.owner) ||
            program.copies(origin.owner) ||
            program.field(origin.field).type.position !== target.type.position
        ) {
            return false;
        }
    }
    return true;
}

export function loanCells(shapes: Shapes): Set<uint32> {
    const program: borrow<Program> = shapes.program;
    let cells = new Set<uint32>();
    let candidates = createList<Id<Field>>();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const owner = new Id<TypeRow>(i);
        if (program.types.open(owner) || !ordinary(shapes, owner)) {
            continue;
        }
        const fields = fieldRun(program, owner);
        for (let j: uint32 = 0; j < fields.count; j += 1) {
            const id = program.at(fields, j);
            const target = program.field(id);
            if (
                target.content.owned() ||
                loan(program, target.type, true) ||
                carried(program, target.type, target.content.read())
            ) {
                continue;
            }
            appendRow(candidates, id);
        }
    }
    const answers = fieldSuppliers(program, shapes.selected.facts, candidates);
    for (let i: uint32 = 0; i < rowCount(candidates); i += 1) {
        const id = rowAt(candidates, i);
        const sources = rowAt(answers, i);
        if (!backed(shapes, program.field(id), sources)) {
            continue;
        }
        cells.insert(id.position);
        for (let k: uint32 = 0; k < rowCount(sources.whole); k += 1) {
            const origin = rowAt(sources.whole, k);
            if (is<LentField>(origin)) {
                cells.insert(origin.field.position);
            }
        }
    }
    return move(cells);
}
