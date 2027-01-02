import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { InstanceKey, RequirementKey } from "@core/storage/key";
import type { ClassLayout, Field } from "@core/storage/layout";
import type { DeclarationId } from "@names/declarations/declaration";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { Requirements } from "@program/targets/needs/carry";
import { Call, type Fact, type Need, type NeedId, Shape } from "@program/targets/needs/need";
import type { Selection } from "@program/targets/publication/select";
import type { Facts } from "@program/targets/selection/facts";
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
import {
    ClassType,
    InterfaceType,
    RecordType,
    type TypeId,
    type TypeRange,
    type TypeRow,
    Variable,
} from "@types/rows/type-rows";
import { Literal } from "../tree/expression.js";
import { distinct, identifierKey } from "../tree/item.js";
import { Type } from "../tree/type.js";
import { argumentsOf, laidOut, shapeOf, typed, typeOwner } from "./application.js";
import { blockKind, nativeBlock, wide } from "./backing.js";
import { applied, fieldAt, fieldRun, identity, inlineCount, openStruct, ownStruct, platformOwner } from "./class.js";
import { type GenericForm, Generics } from "./generic/classes.js";
import { productName, qualifiedProduct, reservedProduct } from "./generic/naming.js";
import { policyClass, policyClosed, policyExcluded, policyOptional, type PolicyStruct } from "./generic/policies.js";
import type { GenericSources } from "./generic/sources.js";
import { loanCells } from "./loan.js";
import { className, type Declarations, title } from "./platform.js";
import { nameStorage, separate, Shapes, ShapeTable } from "./size.js";
import { aggregateType, armType, closedItem } from "./typing.js";
import { plainType } from "./spelling.js";
import { armTag, carrierName, nullablePayload, payloadNames, tagged } from "./union.js";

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
        if (!tagged(program, product)) {
            continue;
        }
        for (let i: uint32 = 0; i < program.types.memberCount(product); i += 1) {
            const arm = program.types.member(product, i);
            const form = generics.number(arm);
            if (form === null) {
                continue;
            }
            const tag = armTag(program, generics, product, arm);
            const known = first.get(form);
            if (known === null) {
                first.set(form, tag);
            } else if (known !== tag) {
                several.insert(form);
            }
        }
    }
    let names = new Map<uint32, string>();
    for (const entry of first) {
        if (!several.contains(entry.key)) {
            names.set(entry.value - 1, generics.at(entry.key).stem);
        }
    }
    return move(names);
}

export function prepareShapes(
    sources: GenericSources,
    selected: Selection,
    owners: Map<uint32, string>,
    declarations: Declarations,
    styleNames: boolean,
): origins<ShapeTable, sources | selected> {
    const program: borrow<Program> = sources.program;
    let table = new ShapeTable(sources, selected, styleNames);
    let indices = zeros(program.types.count());
    let aggregates: Type[] = [];
    const cells = loanCells(new Shapes(program, table, selected, owners, declarations));
    table.loanCells = joinCells(program, table, cells);
    let used = new Set<string>();
    // One struct stands for all applications, so its name has none of the arguments.
    for (let i: uint32 = 0; i < table.generics.count(); i += 1) {
        const first = table.generics.at(i).type;
        if (!laidOut(program, first)) {
            continue;
        }
        const stem = productName(title(formStem(program, selected, table.definitions, first), styleNames), used);
        table.generics.name(i, stem);
    }
    const shapes = new Shapes(program, table, selected, owners, declarations);
    let products: TypeId[] = [];
    let anonymous: TypeId[] = [];
    let applications: TypeId[] = [];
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
            applications.push(type);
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
    for (const type of applications) {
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
    for (const type of applications) {
        products.push(type);
    }
    joinFlags(program, selected, table, indices, aggregates);
    namePolicies(program, selected, table, used);
    nameMembers(program, selected, table);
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
    spreadInteriors(program, table);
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
    if (is<RecordType>(shape)) {
        for (let i: uint32 = 0; i < shape.names.count; i += 1) {
            words.push(title(program.types.fieldName(type, i), true));
        }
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
function interiorParameters(shapes: Shapes): Set<uint32> {
    const program: borrow<Program> = shapes.program;
    const table: borrow<ShapeTable> = shapes.table;
    let result = new Set<uint32>();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (program.types.open(type) || onlyNamed(shapes, type)) {
            continue;
        }
        for (const use of argumentsOf(program, table.definitions, type)) {
            if (interiorValue(shapes, use.actual)) {
                result.insert(use.formal.position);
            }
        }
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const shape = program.types.at(new Id<TypeRow>(i)).shape;
        for (let j: uint32 = 0; is<InterfaceType>(shape) && j < shape.actuals.count; j += 1) {
            const formal = program.types.parameterAt(shape.declaration, j);
            if (formal !== null && interiorValue(shapes, program.types.argument(shape.actuals, j))) {
                result.insert(formal.position);
            }
        }
    }
    const facts: borrow<Facts> = shapes.selected.facts;
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        const own = facts.index.body(i) ? program.generic(id) : null;
        if (own === null) {
            continue;
        }
        const formals = table.definitions.formals(own);
        for (let j: uint32 = 0; j < rowCount(formals); j += 1) {
            const formal = rowAt(formals, j).type;
            const actual = table.definitions.argument(id, formal);
            if (actual !== null && interiorValue(shapes, actual)) {
                result.insert(formal.position);
            }
        }
    }
    // The type of a field that C# cannot write, such as T[N] with an atomic T.
    const requirements: borrow<Requirements> = table.generics.asked.requirements;
    for (let i: uint32 = 0; i < requirements.declared().count(); i += 1) {
        const id: NeedId = new Id<Need>(i);
        const need: borrow<Need> = requirements.need(id);
        if (!is<Shape>(need.fact)) {
            continue;
        }
        const types: borrow<IdList<TypeRow>> = requirements.range(id).types;
        for (let j: uint32 = 0; j < types.count(); j += 1) {
            if (interiorValue(shapes, types.at(j))) {
                result.insert(need.subject.position);
            }
        }
    }
    return move(result);
}

// A function that hands its T on to a parameter with `ref` needs `ref` for T itself. So does one that asks a member of a
// bound that some answer needs with `ref`.
function spreadInteriors(program: Program, table: mut<ShapeTable>): void {
    let known: uint32 = 0;
    while (known !== table.interiors.len() + table.interiorMembers.len()) {
        known = table.interiors.len() + table.interiorMembers.len();
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (!program.types.open(type)) {
                continue;
            }
            for (const use of argumentsOf(program, table.definitions, type)) {
                handOn(program, table.interiors, use.formal, use.actual);
            }
            const shape = program.types.at(type).shape;
            if (is<InterfaceType>(shape)) {
                handAll(program, table.interiors, shape.declaration, shape.actuals);
            }
        }
        const count = table.generics.asked.requirements.declared().count();
        for (let i: uint32 = 0; i < count; i += 1) {
            spreadCall(program, table, new Id<Need>(i));
        }
    }
}

function spreadCall(program: Program, table: mut<ShapeTable>, id: NeedId): void {
    const need: borrow<Need> = table.generics.asked.requirements.need(id);
    const fact: borrow<Fact> = need.fact;
    const open = is<Call>(fact) ? fact.open : null;
    if (is<InstanceKey>(open)) {
        // The copy that the compiler writes for a class has no declaration that hands a parameter on.
        if (open.made()) {
            return;
        }
        handAll(program, table.interiors, open.declaration(), open.actuals);
        return;
    }
    const member = is<RequirementKey>(open) ? table.generics.asked.members.number(id) : null;
    const subject = need.subject.position;
    if (member === null) {
        return;
    }
    if (table.interiors.contains(subject)) {
        table.interiorMembers.insert(member);
    } else if (table.interiorMembers.contains(member) && is<Variable>(program.types.at(need.subject).shape)) {
        table.interiors.insert(subject);
    }
}

function handAll(program: Program, interiors: mut<Set<uint32>>, declaration: DeclarationId, actuals: TypeRange): void {
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        const formal = program.types.parameterAt(declaration, i);
        if (formal !== null) {
            handOn(program, interiors, formal, program.types.argument(actuals, i));
        }
    }
}

function handOn(program: Program, interiors: mut<Set<uint32>>, formal: TypeId, actual: TypeId): void {
    if (interiors.contains(formal.position) && is<Variable>(program.types.at(actual).shape)) {
        interiors.insert(actual.position);
    }
}

function interiorValue(shapes: Shapes, type: TypeId): boolean {
    const program: borrow<Program> = shapes.program;
    return (
        typed(program, type) &&
        !program.types.open(type) &&
        !onlyNamed(shapes, type) &&
        closedItem(shapes, type).interior
    );
}

// Id<Row> can name a class Row of which the program has no value. It has no layout then, and no body supplies what the
// class requires of its arguments. A closed field of a generic class has a layout, but every text writes it with the
// parameters of the class. Neither has a closed C# name.
export function onlyNamed(shapes: Shapes, type: TypeId): boolean {
    const program: borrow<Program> = shapes.program;
    if (openStruct(program, type) && program.classLayout(type) === null) {
        return true;
    }
    const own = typeOwner(program, shapes.table.definitions, type);
    if (own !== null) {
        const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
        if (rowCount(requirements.type(null, type)) < requirements.of(own).count()) {
            return true;
        }
    }
    const union = program.types.kind(type).same(kindUnion);
    if (program.types.kind(type).same(kindCallable)) {
        for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
            if (onlyNamed(shapes, program.types.parameterType(type, i))) {
                return true;
            }
        }
        return onlyNamed(shapes, program.types.resultType(type));
    }
    const count = union
        ? program.types.memberCount(type)
        : applied(program, type)
          ? program.types.argumentCount(type)
          : 0;
    for (let i: uint32 = 0; i < count; i += 1) {
        if (onlyNamed(shapes, union ? program.types.member(type, i) : program.types.argument(type, i))) {
            return true;
        }
    }
    return false;
}

// What one application needs, the struct has for all of them. It can be copied if one application can.
function joinFlags(
    program: Program,
    selected: Selection,
    table: mut<ShapeTable>,
    indices: Uint32Vector,
    aggregates: mut<Type[]>,
): void {
    for (let form: uint32 = 0; form < table.generics.count(); form += 1) {
        let flags = new Type("");
        flags.product = program.types.count() + form;
        flags.moveOnly = true;
        table.generics.flag(form, move(flags));
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const form = table.generics.number(type);
        const index = indices.at(i);
        if (form === null || index === 0) {
            continue;
        }
        const one: borrow<Type> = aggregates[index - 1];
        let flags = table.generics.at(form).flags;
        flags.union = one.union;
        flags.indirect = one.indirect;
        flags.separate = one.separate;
        flags.interior = flags.interior || one.interior;
        flags.retained = flags.retained || one.retained || selected.facts.hasDuty(type);
        flags.called = flags.called || selected.facts.needsExecutorRelease(type);
        flags.moveOnly = flags.moveOnly && one.moveOnly;
        table.generics.flag(form, move(flags));
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const form = table.generics.number(new Id<TypeRow>(i));
        const index = indices.at(i);
        if (form !== null && index !== 0) {
            const flags: borrow<Type> = table.generics.at(form).flags;
            aggregates[index - 1].interior = flags.interior;
            aggregates[index - 1].retained = flags.retained;
            aggregates[index - 1].product = flags.product;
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
}

// HashRow, HashWrap, SameMaybe, NoClone, Number3. The member gives the first word and the type the second.
function nameMembers(program: Program, selected: Selection, table: mut<ShapeTable>): void {
    let used = new Set<string>();
    for (let i: uint32 = 0; i < table.generics.asked.members.count(); i += 1) {
        used.insert(table.generics.asked.members.at(i).name + "Items");
    }
    for (let i: uint32 = 0; i < table.generics.policies.count(); i += 1) {
        const row: borrow<PolicyStruct> = table.generics.policies.at(i);
        if (row.native) {
            continue;
        }
        const name = identifierKey(policyName(program, table, row));
        table.generics.policies.name(i, distinct(name, used));
    }
}

function policyName(program: Program, table: ShapeTable, row: PolicyStruct): string {
    const number = row.member;
    const member = number === null ? "Number" : table.generics.asked.members.at(number).name;
    switch (row.kind) {
        case policyClosed:
            if (number === null && !row.identity) {
                return member + digits(program, row.term);
            }
            return (number === null ? "Identity" : member) + (table.endNames.get(row.term.position) ?? "");
        case policyClass:
            return member + formStemOf(table, row.term);
        case policyOptional:
            return member + "Maybe";
        case policyExcluded:
            return "No" + member;
        default:
            return member;
    }
}

function formStemOf(table: ShapeTable, type: TypeId): string {
    const form: borrow<GenericForm | null> = table.generics.form(type);
    return form === null ? "" : form.stem;
}

function digits(program: Program, term: TypeId): string {
    const value = program.types.staticValue(term);
    const literal = is<string>(value) ? null : scalarLiteral(value);
    return literal === null ? "" : literal.digits;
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
