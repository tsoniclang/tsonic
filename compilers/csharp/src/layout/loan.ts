import type { UnionSupply } from "@program/targets/control/select";
import { Id } from "@base/identity/id";
import type { Field } from "@core/storage/layout";
import { LentField } from "@program/loans/place";
import { fieldSuppliers, type FieldSuppliers } from "@program/targets/selection/loan-suppliers";
import type { TypeRow } from "@types/rows/type-rows";
import { type Shapes, separate } from "./size.js";
import { fieldRun } from "./class.js";
import { appendRow, createList, rowAt, rowCount } from "@platform/list";
import type { BindingRef } from "@core/bodies/structure";
import {
    type Result,
    type SelectedBody,
    type Storage,
    Task,
    SequenceBody,
    AsyncSequence,
} from "@program/targets/control/bodies";
import type { ResultBinding } from "@types/rows/origins";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { Type } from "../tree/type.js";
import { kindSlice, kindCallable, kindInterface } from "@types/domains/domains";
import { scalarName } from "./shape.js";
import { tagged } from "./union.js";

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
    return read && tagged(program, id);
}

// A borrowed binding already identifies its payload. Returning an address
// to the temporary descriptor would outlive the callee's activation.
export function carried(program: Program, type: TypeId, read: boolean): boolean {
    const kind = program.types.kind(type);
    return (
        kind.same(kindSlice) ||
        (read && (kind.same(kindCallable) || kind.same(kindInterface) || scalarName(kind) !== null))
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
    const supply = shapes.selected.unions.binding(body.number, id.position);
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
        retainedLoan(input.storage) ||
        input.storage.escapes ||
        is<SequenceBody | AsyncSequence>(body.form) ||
        (is<Task>(body.form) && body.canSuspend)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        if (rowAt(body.signature.parameters, i).position === id.position) {
            return !supply.narrower;
        }
    }
    return false;
}

export function selectedResult(type: Type, result: Result, supply: UnionSupply | null): Type {
    const stored = result.storedLoan || result.interfaceLoan;
    if (type.union && result.mode.read() && wholeUnion(supply)) {
        let value = type;
        value.address = true;
        if (!stored) {
            value.refReturn = "ref readonly ";
        }
        return value;
    }
    return resultType(type, result.mode.read(), result.mode.owned(), stored);
}

export function resultType(type: Type, read: boolean, ownedResult: boolean, descriptor: boolean): Type {
    if (read && type.union) {
        return new Type("global::Tsonic.Runtime.UnionLoan");
    }
    let result = type;
    result.writableView = type.view && !read;
    result.borrowed = read && type.keyword === "global::Tsonic.Runtime.Binding";
    result.address = !(read && type.scalar) && !result.borrowed && !type.view && !ownedResult;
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

export function retainedLoan(storage: Storage): boolean {
    return storage.storedLoan || storage.interfaceLoan || storage.captured || storage.suspended;
}

export function storedInput(shapes: Shapes, body: SelectedBody, id: BindingRef, type: Type): boolean {
    if (copiedInput(body, id.position)) {
        return false;
    }
    const input = body.binding(id);
    const activation = is<SequenceBody | AsyncSequence>(body.form) || (is<Task>(body.form) && body.canSuspend);
    const storage: borrow<Storage> = input.storage;
    if (input.mode.read() && type.union) {
        const supply = shapes.selected.unions.binding(body.number, id.position);
        return wholeUnion(supply) && (retainedLoan(storage) || activation);
    }
    return (
        !input.mode.owned() &&
        (retainedLoan(storage) || activation) &&
        !type.view &&
        !(
            input.mode.read() &&
            ((type.scalar && !storage.addressRequired && !storage.escapes) ||
                type.borrowed ||
                type.keyword === "global::Tsonic.Runtime.Binding" ||
                type.keyword === "global::Tsonic.Runtime.UnionLoan")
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
                tagged(program, target.type) ||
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
