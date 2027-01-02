import { blockKind, nativeBlock, wide } from "./backing.js";
import { typed } from "./generic/spelling.js";
import { type InstanceKey } from "@core/storage/key";
import { type Facts } from "@program/targets/selection/facts";
import { formKey, argumentsOf } from "./application.js";
import { routineSubject } from "@program/targets/parameters/subject";
import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Field, ClassLayout } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Selection } from "@program/targets/publication/select";
import { optionalPayload } from "@program/types/type-contents";
import { roleSimdPacked } from "@source/facts";
import {
    floating,
    kindArray,
    kindCallable,
    kindChar,
    kindInterface,
    kindUnion,
    numeric,
    produces,
} from "@types/domains/domains";
import { whole } from "@types/domains/integers";
import type { Scalar } from "@types/domains/value";
import { carrierBlock } from "@types/rows/carrier";
import { ClassType, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { Literal } from "../tree/expression.js";
import { distinct, identifierKey } from "../tree/item.js";
import { Type } from "../tree/type.js";
import { fieldAt, fieldRun, identity, inlineCount, ownStruct, platformOwner } from "./class.js";
import { loanCells } from "./loan.js";
import { productName, qualifiedProduct, reservedProduct } from "./generic/naming.js";
import { className, type Declarations, title } from "./platform.js";
import { shapeOf, Written } from "./scopes.js";
import { nameStorage, separate, Shapes, ShapeTable } from "./size.js";
import { aggregateType, armType, plainType, itemType } from "./typing.js";
import { carrierName, nullablePayload, payloadNames, tagged } from "./union.js";
import { type GenericForm, Generics } from "./generic/classes.js";

export function scalarLiteral(value: Scalar): Literal | null {
    const type = plainType(value.kind);
    if (type === null) {
        return null;
    }
    let literal = new Literal(type, value.bits);
    const domain = numeric(value.kind);
    if (value.kind.same(kindChar)) {
        literal.digits = `${value.bits.word3}`;
    } else if (domain !== null && !floating(domain) && !type.wideInteger()) {
        literal.digits = whole(value.bits, domain);
    }
    return literal;
}

function unionHomes(program: Program, selected: Selection): Map<uint32, TypeId> {
    let aliases = new Map<uint32, TypeId>();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (
            !program.types.open(type) &&
            program.types.kind(type).same(kindUnion) &&
            nullablePayload(program, type) === null &&
            selected.facts.names.home(type) !== null
        ) {
            const group = program.types.withoutAbsence(type);
            if (group.same(type) || !aliases.containsKey(group.position)) {
                aliases.set(group.position, type);
            }
        }
    }
    return move(aliases);
}

// An alternative with parameters has the name of its class: Ok in Result<T>. Two applications of one class in the
// written unions keep their own names, such as the two arms of Ok<string> | Ok<int32>.
function formNames(program: Program, generics: Generics, products: TypeId[]): Map<uint32, string> {
    let first = new Map<uint32, uint32>();
    let several = new Set<uint32>();
    for (const product of products) {
        const written = generics.form(product);
        if (!tagged(program, product) || (written !== null && !written.type.same(product))) {
            continue;
        }
        for (let i: uint32 = 0; i < program.types.memberCount(product); i += 1) {
            const arm = program.types.member(product, i);
            const form = generics.number(arm);
            if (form === null) {
                continue;
            }
            const known = first.get(form);
            if (known === null) {
                first.set(form, arm.position);
            } else if (known !== arm.position) {
                several.insert(form);
            }
        }
    }
    let names = new Map<uint32, string>();
    for (const entry of first) {
        if (!several.contains(entry.key)) {
            names.set(entry.value, generics.at(entry.key).stem);
        }
    }
    return move(names);
}

export function prepareShapes(
    program: Program,
    selected: Selection,
    owners: Map<uint32, string>,
    declarations: Declarations,
    styleNames: boolean,
): origins<ShapeTable, program | selected> {
    let table = new ShapeTable(program, selected, styleNames);
    let indices = zeros(program.types.count());
    let aggregates: Type[] = [];
    const cells = loanCells(new Shapes(program, table, selected, owners, declarations));
    table.loanCells = joinCells(program, table, cells);
    let used = new Set<string>();
    // One struct stands for all applications, so its name has none of the arguments.
    for (let i: uint32 = 0; i < table.generics.count(); i += 1) {
        const first = table.generics.at(i).type;
        const stem = productName(title(formStem(program, selected, table.definitions, first), styleNames), used);
        table.generics.name(i, stem);
    }
    const shapes = new Shapes(program, table, selected, owners, declarations);
    let products: TypeId[] = [];
    let anonymous: TypeId[] = [];
    let applied: TypeId[] = [];
    const aliases = unionHomes(program, selected);
    let stems = new Set<string>();
    let repeated = new Set<string>();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (program.types.open(type)) {
            continue;
        }
        if (
            !ownStruct(program, type) &&
            (!program.types.kind(type).same(kindUnion) || optionalPayload(program, type) !== null)
        ) {
            continue;
        }
        if (!program.types.withoutAbsence(type).same(type)) {
            continue;
        }
        if (table.generics.number(type) !== null) {
            applied.push(type);
            continue;
        }
        if (!aliases.containsKey(type.position) && selected.facts.names.home(type) === null) {
            anonymous.push(type);
            continue;
        }
        const stem = className(title(selected.facts.names.plainType(aliases.get(type.position) ?? type), styleNames));
        if (!stems.insert(stem)) {
            repeated.insert(stem);
        }
        products.push(type);
    }
    for (const type of applied) {
        aggregates.push(calculate(shapes, type, ""));
        indices.replace(type.position, aggregates.len());
    }
    for (const type of products) {
        const chosen = aliases.get(type.position) ?? type;
        const plain = selected.facts.names.plainType(chosen);
        const stem = className(title(plain, styleNames));
        const name =
            repeated.contains(stem) || reservedProduct(stem) || used.contains(stem)
                ? qualifiedProduct(selected.facts.names, chosen, stems, used, styleNames)
                : stem;
        aggregates.push(calculate(shapes, type, productName(name, used)));
        indices.replace(type.position, aggregates.len());
    }
    for (const stem of stems) {
        used.insert(stem);
    }
    for (const type of anonymous) {
        const name = program.types.kind(type).same(kindUnion)
            ? carrierName(table.definitions, type)
            : selected.facts.names.type(type);
        aggregates.push(calculate(shapes, type, productName(title(name, styleNames), used)));
        indices.replace(type.position, aggregates.len());
        products.push(type);
    }
    for (const type of applied) {
        products.push(type);
    }
    joinFlags(program, selected, table, indices, aggregates);
    namePolicies(program, selected, table, used);
    table.payloads = payloadNames(
        program,
        table.generics,
        selected.facts.names,
        products,
        formNames(program, table.generics, products),
    );
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const plain = program.types.withoutAbsence(new Id<TypeRow>(i));
        if (plain.position !== i) {
            indices.replace(i, indices.at(plain.position));
        }
    }
    table.indices = move(indices);
    table.aggregates = move(aggregates);
    nameStorage(program, selected, table);
    let interiors = interiorParameters(new Shapes(program, table, selected, owners, declarations));
    table.interiors = move(interiors);
    return move(table);
}

// The name of a declaration without its arguments: the class, the alias, or the fields and alternatives of an open form.
function formStem(program: Program, selected: Selection, definitions: Definitions, type: TypeId): string {
    const shape = program.types.at(type).shape;
    if (is<ClassType>(shape)) {
        return program.name(shape.declaration);
    }
    const pattern = shapeOf(program, definitions, type);
    const name = pattern === null ? null : pattern.name;
    if (name !== null) {
        return name;
    }
    if (program.types.kind(type).same(kindUnion)) {
        return definitions.unionName(type);
    }
    let words: string[] = [];
    const fields = fieldRun(program, type);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        words.push(title(program.field(program.at(fields, i)).name, true));
    }
    return words.len() === 0 ? selected.facts.names.type(type) : words.join("");
}

// A loan cell and an interior word belong to the declaration of a field, so every application has them.
function joinCells(program: Program, table: ShapeTable, cells: Set<uint32>): Set<uint32> {
    let places = new PairIndex();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const form = table.generics.number(type);
        if (form === null || !ownStruct(program, type)) {
            continue;
        }
        const fields = fieldRun(program, type);
        for (let j: uint32 = 0; j < fields.count; j += 1) {
            if (cells.contains(program.at(fields, j).position)) {
                places.insert(form, j, 1);
            }
        }
    }
    let result = new Set<uint32>();
    for (const cell of cells) {
        result.insert(cell);
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const form = table.generics.number(type);
        if (form === null || !ownStruct(program, type)) {
            continue;
        }
        const fields = fieldRun(program, type);
        for (let j: uint32 = 0; j < fields.count; j += 1) {
            if (places.lookup(form, j) !== null) {
                result.insert(program.at(fields, j).position);
            }
        }
    }
    return move(result);
}

// An argument with an atomic word or an interior cell. Its parameter is read through `ref` in every application.
function interiorParameters(shapes: Shapes): PairIndex {
    const program: borrow<Program> = shapes.program;
    const table: borrow<ShapeTable> = shapes.table;
    let result = new PairIndex();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (program.types.open(type)) {
            continue;
        }
        for (const use of argumentsOf(program, table.definitions, new Written(null, type, 0))) {
            if (interiorValue(shapes, use.actual.type)) {
                result.insert(use.declaration, use.position, 1);
            }
        }
    }
    const facts: borrow<Facts> = shapes.selected.facts;
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        const declaration = facts.index.body(i) ? program.generic(id) : null;
        if (declaration === null) {
            continue;
        }
        const subject = routineSubject(program, shapes.selected, id);
        for (let j = subject.offset; j < subject.count; j += 1) {
            if (interiorValue(shapes, subject.actual(program, j))) {
                result.insert(declaration.position, j - subject.offset, 1);
            }
        }
    }
    return move(result);
}

function interiorValue(shapes: Shapes, type: TypeId): boolean {
    return (
        typed(shapes.program, type) &&
        !shapes.program.types.open(type) &&
        itemType(shapes, null, new Written(null, type, 0)).interior
    );
}

// What one application needs, the struct has for all of them.
function joinFlags(
    program: Program,
    selected: Selection,
    table: ShapeTable,
    indices: Uint32Vector,
    aggregates: mut<Type[]>,
): void {
    let interior = zeros(table.generics.count());
    let retained = zeros(table.generics.count());
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const form = table.generics.number(type);
        const index = indices.at(i);
        if (form === null || index === 0) {
            continue;
        }
        if (aggregates[index - 1].interior) {
            interior.replace(form, 1);
        }
        if (aggregates[index - 1].retained || selected.facts.hasDuty(type)) {
            retained.replace(form, 1);
        }
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const form = table.generics.number(new Id<TypeRow>(i));
        const index = indices.at(i);
        if (form !== null && index !== 0) {
            aggregates[index - 1].interior = interior.at(form) !== 0;
            aggregates[index - 1].retained = retained.at(form) !== 0;
            aggregates[index - 1].product = program.types.count() + form;
        }
    }
}

function namePolicies(program: Program, selected: Selection, table: mut<ShapeTable>, used: Set<string>): void {
    let stemsForEnds = new Set<string>();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (!program.types.open(type)) {
            const name =
                program.types.kind(type).same(kindUnion) && selected.facts.names.home(type) === null
                    ? carrierName(table.definitions, type)
                    : selected.facts.names.type(type);
            const stem = identifierKey(className(title(name, true)));
            let policy = distinct(stem, stemsForEnds);
            while (
                used.contains("Release" + policy) ||
                used.contains("Unwind" + policy) ||
                used.contains("Items" + policy)
            ) {
                policy = distinct(stem, stemsForEnds);
            }
            table.endNames.set(i, policy);
        }
    }
    for (let i: uint32 = 0; i < table.generics.count(); i += 1) {
        const form: borrow<GenericForm> = table.generics.at(i);
        const key = formKey(program, table.definitions, form.type);
        if (table.generics.policies.shared(key).len() !== 0) {
            const stem = identifierKey(
                className(title(formStem(program, selected, table.definitions, form.type), true)),
            );
            let policy = distinct(stem, stemsForEnds);
            while (used.contains("Items" + policy)) {
                policy = distinct(stem, stemsForEnds);
            }
            table.formNames.set(i, policy);
        }
    }
}

// Follow only in-place ownership. An indirect edge ends the search even
// when its payload recursively owns this type. Repeated shapes in a diamond
// contribute their storage requirements once.
function calculate(shapes: Shapes, type: TypeId, name: string): Type {
    const program: borrow<Program> = shapes.program;
    let result = new Type(name);
    result.product = type.position;
    result.indirect = identity(program, type);
    result.separate = separate(shapes, type);
    result.retained = result.separate;
    result.union = program.types.kind(type).same(kindUnion);
    let seen = new Set<uint32>();
    let todo: TypeId[] = [type];
    for (let at: uint32 = 0; at < todo.len(); at += 1) {
        const part = todo[at];
        if (!seen.insert(part.position)) {
            continue;
        }
        const kind = program.types.kind(part);
        const carrier = program.types.carrier(part);
        if (carrier !== null && !carrierBlock.same(carrier.kind)) {
            result.interior = true;
            result.moveOnly = true;
            continue;
        }
        if (!result.retained && separate(shapes, part)) {
            result.retained = true;
        }
        if (platformOwner(program, part)) {
            result.retained = true;
            result.moveOnly = true;
            continue;
        }
        if (kind.same(kindArray)) {
            result.retained = true;
            todo.push(program.types.argument(part, 0));
            continue;
        }
        if (wide(shapes, part) || identity(program, part) || nativeBlock(shapes, part)) {
            result.retained = true;
            if (
                produces(kind) ||
                identity(program, part) ||
                blockKind(kind) ||
                kind.same(kindCallable) ||
                kind.same(kindInterface)
            ) {
                result.moveOnly = true;
            }
        } else if (kind.same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.memberCount(part); i += 1) {
                todo.push(program.types.member(part, i));
            }
        } else if (ownStruct(program, part)) {
            const fields = fieldRun(program, part);
            for (let i: uint32 = 0; i < fields.count; i += 1) {
                const field: Field = fieldAt(program, part, i);
                if (field.content.owned()) {
                    todo.push(field.type);
                }
            }
        }
    }
    return result;
}

// The value of a vector: its lanes without a header, in place or behind an immutable range.
export function packedLanes(program: Program, id: TypeId): boolean {
    const row: borrow<ClassLayout | null> = program.classLayout(id);
    return row !== null && roleSimdPacked.same(row.form.runtime) && inlineCount(program, id) !== null;
}

export function storage(shapes: Shapes, type: TypeId): boolean {
    if (shapes.program.types.carrier(type) !== null) {
        return false;
    }
    const program: borrow<Program> = shapes.program;
    if (wide(shapes, type) || nativeBlock(shapes, type) || identity(program, type) || platformOwner(program, type)) {
        return true;
    }
    const payload = optionalPayload(program, type);
    if (payload !== null) {
        return nullablePayload(program, type) === null && storage(shapes, payload);
    }
    if (!ownStruct(program, type) && !program.types.kind(type).same(kindUnion)) {
        return false;
    }
    return aggregateType(shapes, type).retained;
}

export function movableOnly(shapes: Shapes, type: TypeId): boolean {
    return !armType(shapes, type).copyMethod();
}
