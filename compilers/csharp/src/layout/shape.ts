import { loanCells, memberConvention } from "./loan.js";
import type { Definitions, Representatives } from "@program/targets/definitions";
import {
    Members,
    Product,
    fixArguments,
    linkPolicies,
    nameStored,
    productName,
    qualifiedProduct,
    reservedProduct,
} from "./products.js";
import type { Declaration } from "@names/declarations/declaration";
import { applicationOf, openField } from "./application.js";
import { BindingRef } from "@core/bodies/structure";
import type { InstanceKey } from "@core/storage/key";
import { rowCount } from "@platform/list";
import { Host, ConstructorBody, Ordinary } from "@program/targets/control/bodies";
import { carrierName, nullablePayload, payloadNames } from "./union.js";
import { type Carrier, carrierBlock } from "@types/rows/carrier";
import { Element, carrierType } from "./carrier.js";
import { rolePointer, roleSimdPacked } from "@source/facts";
import { qualified, type Declarations } from "./platform.js";
import { distinct, identifierKey } from "../tree/item.js";
import { whole } from "@types/domains/integers";
import { numeric, floating } from "@types/domains/domains";
import type { Scalar } from "@types/domains/value";
import { Literal } from "../tree/expression.js";
import type { Selection } from "@program/targets/publication/select";
import { Cleanup } from "@core/storage/layout";
import { zeros } from "@base/identity/uint32-vector";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import type { Field, ClassLayout } from "@core/storage/layout";
import { className, title } from "./platform.js";
import { Shapes, ShapeTable, separate, fits, circularApplications, nameStorage } from "./size.js";
import {
    identity,
    clrHandle,
    opaqueValue,
    fieldAt,
    fieldRun,
    ownStruct,
    inlineCount,
    nativeHandle,
    storedHandle,
    storedSlot,
    scalarName,
    platformOwner,
} from "./class.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import {
    type Kind,
    produces,
    steps,
    kindNever,
    kindInterface,
    kindCallable,
    kindUnion,
    kindString,
    kindArray,
    kindList,
    kindSlice,
    kindAbsence,
    kindError,
    kindVoid,
    kindChar,
} from "@types/domains/domains";
import { Type } from "../tree/type.js";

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

export function plainType(kind: Kind): Type | null {
    if (kind.same(kindInterface) || kind.same(kindCallable)) {
        let binding = new Type("global::Tsonic.Runtime.Binding");
        binding.retained = true;
        return binding;
    }
    if (kind.same(kindString)) {
        return new Type("string");
    }
    if (kind.same(kindAbsence)) {
        return new Type("byte");
    }
    if (kind.same(kindError)) {
        return errorType();
    }
    if (kind.same(kindVoid) || kind.same(kindNever)) {
        return new Type("void");
    }
    const name = scalarName(kind);
    if (name === null) {
        return null;
    }
    let type = new Type(name);
    type.scalar = true;
    return type;
}

export function blockKind(kind: Kind): boolean {
    return kind.same(kindArray) || kind.same(kindList);
}

export function nativeBlock(shapes: Shapes, type: TypeId): boolean {
    const kind = shapes.program.types.kind(type);
    if (kind.same(kindInterface) || kind.same(kindCallable)) {
        return shapes.selected.facts.hasDuty(type) || shapes.table.platformEnd.at(type.position) !== 0;
    }
    return produces(kind) || blockKind(kind);
}

// Use the selected closed payloads for function and interface values.
// An imported delegate without a closed construction can still own a target.
export function selectedPlain(shapes: Shapes, type: TypeId): Type | null {
    const nullable = nullablePayload(shapes.program, type);
    if (nullable !== null) {
        const kind = shapes.program.types.kind(nullable);
        const payload = plainType(kind) ?? handleValue(shapes, nullable);
        if (payload === null) {
            return null;
        }
        let result = new Type(payload.keyword + "?");
        result.nullableReference =
            kind.same(kindString) || clrHandle(shapes.program, nullable) || storedHandle(shapes.program, nullable);
        return result;
    }
    let value = plainType(shapes.program.types.storageKind(type));
    if (value !== null && value.keyword === "global::Tsonic.Runtime.Binding") {
        value.retained = nativeBlock(shapes, type);
    }
    return value;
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

export function prepareShapes(
    program: Program,
    selected: Selection,
    owners: Map<uint32, string>,
    declarations: Declarations,
    styleNames: boolean,
): origins<ShapeTable, program | selected> {
    let table = new ShapeTable(program, selected);
    table.styleNames = styleNames;
    let indices = zeros(program.types.count());
    let aggregates: Type[] = [];
    const cells = loanCells(new Shapes(program, table, selected, owners, declarations));
    table.loanCells = move(cells);
    const shapes = new Shapes(program, table, selected, owners, declarations);
    let used = new Set<string>();
    let products: TypeId[] = [];
    let anonymous: TypeId[] = [];
    let records: TypeId[] = [];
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
            (!program.types.kind(type).same(kindUnion) || nullablePayload(program, type) !== null)
        ) {
            continue;
        }
        if (!program.types.withoutAbsence(type).same(type)) {
            continue;
        }
        if (!aliases.containsKey(type.position) && selected.facts.names.home(type) === null) {
            if (applicationOf(program, table.definitions, type) === null) {
                anonymous.push(type);
            } else {
                records.push(type);
            }
            continue;
        }
        const stem = className(title(selected.facts.names.plainType(aliases.get(type.position) ?? type), styleNames));
        if (!stems.insert(stem)) {
            repeated.insert(stem);
        }
        products.push(type);
    }
    let candidates: TypeId[] = [];
    for (const type of products) {
        candidates.push(type);
    }
    for (const type of records) {
        candidates.push(type);
    }
    let families = productsOf(shapes, candidates);
    for (const type of records) {
        // A record without other applications of its alias keeps the name of its fields.
        if (families.containsKey(type.position)) {
            products.push(type);
        } else {
            anonymous.push(type);
        }
    }
    let names = new Map<uint32, string>();
    for (const type of products) {
        if (families.containsKey(type.position)) {
            const primary = families[type.position].primary;
            if (!names.containsKey(primary)) {
                const name = program.name(new Id<Declaration>(families[type.position].owner));
                names.set(primary, productName(title(name, styleNames), used));
            }
        }
    }
    for (const type of products) {
        if (families.containsKey(type.position)) {
            const stem = names[families[type.position].primary];
            families[type.position].stem = stem;
            aggregates.push(calculate(shapes, type, stem));
            indices.replace(type.position, aggregates.len());
            continue;
        }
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
    nameStored(program, selected.facts.names, families, used, styleNames);
    for (const stem of stems) {
        used.insert(stem);
    }
    for (const type of anonymous) {
        const name = program.types.kind(type).same(kindUnion)
            ? carrierName(program, table.definitions, type)
            : selected.facts.names.type(type);
        aggregates.push(calculate(shapes, type, productName(title(name, styleNames), used)));
        indices.replace(type.position, aggregates.len());
        products.push(type);
    }
    namePolicies(program, selected, table, used);
    table.payloads = payloadNames(program, selected.facts.names, products);
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const plain = program.types.withoutAbsence(new Id<TypeRow>(i));
        if (plain.position !== i) {
            indices.replace(i, indices.at(plain.position));
        }
    }
    table.indices = move(indices);
    table.aggregates = move(aggregates);
    const complete = new Shapes(program, table, selected, owners, declarations);
    let closed = new Map<uint32, Type>();
    for (const type of products) {
        if (families.containsKey(type.position)) {
            const name = closeProduct(complete, families, type);
            closed.set(table.indices.at(type.position) - 1, calculate(complete, type, name));
        }
    }
    for (const entry of closed) {
        table.aggregates[entry.key] = entry.value;
    }
    table.products = move(families);
    nameStorage(program, selected, table);
    return move(table);
}

function namePolicies(program: Program, selected: Selection, table: mut<ShapeTable>, used: Set<string>): void {
    let stemsForEnds = new Set<string>();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (!program.types.open(type)) {
            const name =
                program.types.kind(type).same(kindUnion) && selected.facts.names.home(type) === null
                    ? carrierName(program, table.definitions, type)
                    : selected.facts.names.type(type);
            const stem = identifierKey(className(title(name, true)));
            let policy = distinct(stem, stemsForEnds);
            while (used.contains("Release" + policy) || used.contains("Unwind" + policy)) {
                policy = distinct(stem, stemsForEnds);
            }
            table.endNames.set(i, policy);
        }
    }
}

export function aggregateType(shapes: Shapes, type: TypeId): borrow<Type, shapes> {
    const index = shapes.table.indices.at(type.position);
    if (index === 0) {
        throw new Error("Expected a closed aggregate layout");
    }
    return shapes.table.aggregates[index - 1];
}

// Follow only in-place ownership. An indirect edge ends the search even
// when its payload recursively owns this type. Repeated shapes in a diamond
// contribute their storage requirements once.
function calculate(shapes: Shapes, type: TypeId, name: string): Type {
    const program: borrow<Program> = shapes.program;
    let result = new Type(name);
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

// A policy releases one complete value. A nested container has its own
// policy id, distinct from the one inside its closed CLR type.
export function wide(shapes: Shapes, id: TypeId): boolean {
    const program: borrow<Program> = shapes.program;
    const count = inlineCount(program, id);
    const row = program.classLayout(id);
    return (
        count !== null &&
        row !== null &&
        !roleSimdPacked.same(row.form.runtime) &&
        !fits(shapes, program.types.argument(id, 0), count)
    );
}

// The value of a vector: its lanes without a header, in place or behind an immutable range.
export function packedLanes(program: Program, id: TypeId): boolean {
    const row: borrow<ClassLayout | null> = program.classLayout(id);
    return row !== null && roleSimdPacked.same(row.form.runtime) && inlineCount(program, id) !== null;
}

export function handleValue(shapes: Shapes, id: TypeId): Type | null {
    const program: borrow<Program> = shapes.program;
    if (clrHandle(program, id)) {
        return managedType();
    }
    const stored = storedHandle(program, id);
    if (stored || opaqueValue(program, id)) {
        const row: borrow<ClassLayout | null> = program.classLayout(id);
        if (row === null) {
            return null;
        }
        const key = row.form.external;
        const external = key === null ? null : shapes.declarations.get(key);
        let name = "";
        if (external !== null) {
            const path = qualified(external.split("\u0060")[0]);
            if (path === null) {
                return null;
            }
            name = "global::" + path;
        } else {
            const owner = shapes.owners.get(program.site(row.origin).module.position);
            if (owner === null) {
                return null;
            }
            name = `${owner}.${className(row.name)}`;
        }
        let args: string[] = [];
        for (let i: uint32 = 0; i < program.types.argumentCount(id); i += 1) {
            const part = elementType(shapes, program.types.argument(id, i));
            if (
                part === null ||
                part.view ||
                (part.storage() && (!stored || !storedSlot(program, id, i))) ||
                part.keyword === "void"
            ) {
                return null;
            }
            args.push(part.keyword);
        }
        return new Type(args.len() === 0 ? name : name + "<" + args.join(", ") + ">");
    }
    const count = inlineCount(program, id);
    if (count === null && (!nativeHandle(program, id) || program.types.argumentCount(id) !== 1)) {
        return null;
    }
    const row: borrow<ClassLayout | null> = program.classLayout(id);
    if (row === null) {
        return null;
    }
    const arg = program.types.argument(id, 0);
    const item = elementType(shapes, arg);
    if (roleSimdPacked.same(row.form.runtime) && count !== null && item !== null && program.types.kind(arg).numeric()) {
        // The lanes of an element in raw memory lie in its bytes.
        const inline = shapes.table.addressed.inline.contains(id.position) || fits(shapes, arg, count);
        const name = inline ? `V${count}<${item.keyword}>` : `global::System.ReadOnlyMemory<${item.keyword}>`;
        let packed = new Type(name);
        packed.inlineStorage = inline ? name : "";
        packed.viewItem = item.keyword;
        packed.include(item);
        return packed;
    }
    if (rolePointer.same(row.form.runtime) && item !== null) {
        return new Type(`RawAddress<${item.keyword}>`);
    }
    if (
        item === null ||
        (item.storage() && !backedElement(program, arg, item)) ||
        item.view ||
        item.keyword === "void" ||
        is<Cleanup>(program.cleanup(arg))
    ) {
        return null;
    }
    const owner = shapes.owners.get(program.site(row.origin).module.position);
    if (owner === null) {
        return null;
    }
    const storage = count === null ? "" : wide(shapes, id) ? `, ${item.keyword}[]` : `, V${count}<${item.keyword}>`;
    let result = new Type(`${owner}.${className(row.name)}<${item.keyword}${storage}>`);
    result.retained = wide(shapes, id);
    result.interior = count !== null && !result.retained && item.interior;
    result.include(item);
    return result;
}

// A file provider can keep an unmanaged descriptor only when its
// complete physical value has a duplicate and release implementation.
export function backedElement(program: Program, id: TypeId, type: Type): boolean {
    if (program.types.kind(id).same(kindArray)) {
        return type.policy === null;
    }
    return ownStruct(program, id) && type.copyMethod() && !type.indirect;
}

export function structOwner(shapes: Shapes, type: TypeId): boolean {
    const row: borrow<ClassLayout | null> = shapes.program.classLayout(type);
    const key = row === null ? null : row.form.external;
    return key !== null && platformOwner(shapes.program, type) && shapes.declarations.value(key);
}

function structName(shapes: Shapes, type: TypeId): string {
    const program: borrow<Program> = shapes.program;
    const row: borrow<ClassLayout | null> = program.classLayout(type);
    const key = row === null ? null : row.form.external;
    const linked = key === null ? null : shapes.declarations.get(key);
    const path = linked === null ? null : qualified(linked.split("\u0060")[0]);
    if (path === null) {
        throw new Error("A struct owner without its CLR name");
    }
    let args: string[] = [];
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        const part = elementType(shapes, program.types.argument(type, i));
        if (part === null) {
            throw new Error("A struct owner needs closed arguments");
        }
        args.push(part.keyword);
    }
    return "global::" + path + (args.len() === 0 ? "" : "<" + args.join(", ") + ">");
}

export function foreignType(shapes: Shapes, owner: TypeId): Type {
    const inline = structOwner(shapes, owner);
    let type = new Type(
        inline ? `global::Tsonic.Runtime.ForeignValue<${structName(shapes, owner)}>` : "global::Tsonic.Runtime.Foreign",
    );
    type.foreignValue = inline;
    type.moveOnly = true;
    type.retained = true;
    return type;
}

export function carrierValue(shapes: Shapes, row: Carrier): Type | null {
    const program: borrow<Program> = shapes.program;
    const id = row.element;
    const part = elementType(shapes, id);
    if (part === null) {
        return null;
    }
    const layout = program.classLayout(id);
    const pointer = layout !== null && rolePointer.same(layout.form.runtime);
    const name = part.indirect ? "global::Tsonic.Runtime.Owner" : part.keyword;
    const element = new Element(
        id,
        program.types.kind(id),
        name,
        pointer,
        pointer && !shapes.table.addressed.origin.isEmpty(),
    );
    let value = new Type(carrierType(row, element));
    value.moveOnly = true;
    value.interior = !carrierBlock.same(row.kind);
    value.viewItem = name;
    value.include(part);
    return value;
}

function elementCarrier(shapes: Shapes, id: TypeId): Type | null {
    const carrier = shapes.program.types.carrier(id);
    return carrier === null ? null : carrierValue(shapes, carrier);
}

function elementType(shapes: Shapes, type: TypeId): Type | null {
    const program: borrow<Program> = shapes.program;
    const kind = program.types.storageKind(type);
    if (kind.same(kindNever)) {
        return new Type("byte");
    }
    let part =
        selectedPlain(shapes, type) ??
        elementCarrier(shapes, type) ??
        handleValue(shapes, type) ??
        taskType(shapes, type) ??
        sequenceType(shapes, type);
    if (part === null && platformOwner(program, type)) {
        part = foreignType(shapes, type);
    }
    if (part === null) {
        if (!ownStruct(program, type) && !kind.same(kindUnion)) {
            return null;
        }
        part = identity(program, type) ? new Type("global::Tsonic.Runtime.Owner") : aggregateType(shapes, type);
        part.indirect = identity(program, type);
    }
    // A zero-filled matrix duplicates independently allocated zero rows.
    if (kind.same(kindArray) && part.policy === null) {
        return part;
    }
    if (wide(shapes, type)) {
        part.policy = type.position;
    }
    if (part.block || !part.copyMethod() || (plainType(kind) === null && is<Cleanup>(program.cleanup(type)))) {
        part.policy = type.position;
    }
    return part;
}

function policy(shapes: Shapes, part: Type): string {
    return itemPolicy(shapes, part, part.keyword);
}

function itemPolicy(shapes: Shapes, part: Type, name: string): string {
    const id = part.policy;
    if (id !== null) {
        return `CompilerServices.Release${shapes.table.endNames[id]}`;
    }
    if (part.storage()) {
        return `StoredItems<${name}>`;
    }
    return `PlainItems<${name}>`;
}

export function storage(shapes: Shapes, type: TypeId): boolean {
    if (shapes.program.types.carrier(type) !== null) {
        return false;
    }
    const program: borrow<Program> = shapes.program;
    if (wide(shapes, type) || nativeBlock(shapes, type) || identity(program, type) || platformOwner(program, type)) {
        return true;
    }
    if (
        !ownStruct(program, type) &&
        (!program.types.kind(type).same(kindUnion) || nullablePayload(program, type) !== null)
    ) {
        return false;
    }
    return aggregateType(shapes, type).retained;
}

export function taskType(shapes: Shapes, type: TypeId): Type | null {
    const program: borrow<Program> = shapes.program;
    if (!produces(program.types.kind(type))) {
        return null;
    }
    return workType(shapes, program.types.argument(type, 0), steps(program.types.kind(type)) ? "Cursor" : "Job");
}

// LLD 5a. Use exactly the task payload policy for the dedicated owner.
export function workType(shapes: Shapes, inner: TypeId, name: string): Type | null {
    const kind = shapes.program.types.kind(inner);
    const part =
        kind.same(kindVoid) || kind.same(kindNever)
            ? new Type("global::Tsonic.Runtime.Unit")
            : elementType(shapes, inner);
    if (part === null) {
        return null;
    }
    const release = policy(shapes, part);
    const args = `${part.keyword}, ${release}`;
    const generator = name === "Cursor";
    let result = new Type(generator ? `Cursor<${part.keyword}>` : `${name}<${args}>`);
    if (generator) {
        result.runner = `Producer<${args}>`;
    } else if (name === "Job") {
        result.runner = `Execution<${args}>`;
    }
    if (generator) {
        result.item = part.keyword;
        result.itemPolicy = release;
    }
    result.policy = part.policy;
    result.retained = true;
    result.moveOnly = true;
    result.include(part);
    return result;
}

export function sequenceType(shapes: Shapes, type: TypeId): Type | null {
    return sequenceStorage(shapes, type, false);
}

// An imported array owns a backing block until the public call returns.
export function sequenceStorage(shapes: Shapes, type: TypeId, backing: boolean): Type | null {
    const program: borrow<Program> = shapes.program;
    const kind = program.types.kind(type);
    if (!blockKind(kind) && !kind.same(kindSlice)) {
        return null;
    }
    const element = program.types.argument(type, 0);
    const part = elementType(shapes, element);
    if (part === null || part.keyword === "void") {
        return null;
    }
    const view = kind.same(kindSlice) && !backing;
    const count = kind.same(kindArray) ? program.types.size(program.types.extent(type)) : null;
    const storage =
        count !== null &&
        shapes.table.placement.at(type.position) === 0 &&
        (shapes.table.addressed.inline.contains(type.position) || fits(shapes, element, count))
            ? `V${count}<${part.keyword}>`
            : "";
    const tracked =
        shapes.selected.facts.hasDuty(element) ||
        shapes.table.platformEnd.at(element.position) !== 0 ||
        (part.storage() && (part.inlineStorage.isEmpty() || part.ownsElements()));
    const block = storage.isEmpty()
        ? `ListBlock<${part.keyword}, ${policy(shapes, part)}>`
        : count !== null && count !== 0 && tracked
          ? `OwnedFixed<${part.keyword}, ${storage}, ${policy(shapes, part)}>`
          : `Fixed<${part.keyword}, ${storage}>`;
    let result = new Type(view ? `Slice<${part.keyword}>` : block);
    result.inlineStorage = storage;
    result.interior = !storage.isEmpty() && part.interior;
    result.emptyArray = count !== null && count === 0;
    result.policy = part.policy;
    result.include(part);
    result.retainedElement = part.storage();
    result.block = !view;
    result.view = view;
    result.viewItem = part.keyword;
    return result;
}

// Every arm uses the same representation here as it has in an ordinary slot.
export function armType(shapes: Shapes, arm: TypeId): Type {
    const program: borrow<Program> = shapes.program;
    if (platformOwner(program, arm)) {
        return foreignType(shapes, arm);
    }
    const plain = selectedPlain(shapes, arm) ?? elementCarrier(shapes, arm) ?? handleValue(shapes, arm);
    if (plain !== null) {
        return plain;
    }
    return taskType(shapes, arm) ?? sequenceType(shapes, arm) ?? aggregateType(shapes, arm);
}

export function movableOnly(shapes: Shapes, type: TypeId): boolean {
    return !armType(shapes, type).copyMethod();
}

export function errorType(): Type {
    return new Type("global::Tsonic.Runtime.ErrorValue");
}

export function managedType(): Type {
    return new Type("object");
}

// A struct without an end is copied and replaced like a scalar.
function plainStruct(shapes: Shapes, type: TypeId): boolean {
    return (
        ownStruct(shapes.program, type) &&
        !identity(shapes.program, type) &&
        !separate(shapes, type) &&
        shapes.table.released.at(type.position) === 0
    );
}

function application(shapes: Shapes, id: TypeId, primary: uint32): Product | null {
    if (identity(shapes.program, id) || separate(shapes, id)) {
        return null;
    }
    const definitions: borrow<Definitions> = shapes.table.definitions;
    const use = applicationOf(shapes.program, definitions, id);
    if (use === null) {
        return null;
    }
    const count = use.actuals.len();
    let sources: TypeId[] = [];
    for (const actual of use.actuals) {
        sources.push(actual);
    }
    let product = new Product(primary, use.declaration, move(sources));
    for (let i: uint32 = 0; i < count; i += 1) {
        product.names.push(count === 1 ? "T" : `T${i + 1}`);
    }
    const fields = fieldRun(shapes.program, id);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = fieldAt(shapes.program, id, i);
        const open = openField(shapes.program, definitions, id, i);
        if (open !== null && shapes.program.types.kind(open).same(kindList)) {
            const position = product.slot(shapes.program, shapes.program.types.argument(open, 0));
            if (position === null || !shapes.program.types.kind(field.type).same(kindList)) {
                return null;
            }
            product.policies.insert(position);
        } else if (open !== null && shapes.program.types.open(open)) {
            if (product.slot(shapes.program, open) !== null) {
                const part = selectedPlain(shapes, field.type);
                const simple =
                    part === null
                        ? plainStruct(shapes, field.type)
                        : part.scalar || part.keyword === "string" || part.nullable();
                if (!simple) {
                    return null;
                }
            } else if (!product.connect(shapes.program, definitions, open, field.type)) {
                return null;
            }
        }
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const actual = use.actuals[i];
        const kind = shapes.program.types.kind(actual);
        if (scalarName(kind) !== null) {
            continue;
        }
        if (
            identity(shapes.program, actual) ||
            (!ownStruct(shapes.program, actual) && !kind.same(kindUnion) && !kind.same(kindString))
        ) {
            return null;
        }
    }
    return move(product);
}

// Type arguments are proper subterms. Nominal fields (which may be
// recursive) are never followed here. Calculate policy from the closed
// element even when another family supplies its C# spelling.
function closeProduct(shapes: Shapes, families: mut<Map<uint32, Product>>, type: TypeId): string {
    const key = type.position;
    if (families[key].actuals.len() === 0) {
        let actuals: string[] = [];
        let policies = new Map<uint32, string>();
        for (let i: uint32 = 0; i < families[key].sources.len(); i += 1) {
            const actual = families[key].sources[i];
            const part = elementType(shapes, actual);
            if (part === null) {
                throw new Error("Missing element layout for a selected product argument");
            }
            const name = families.containsKey(actual.position) ? closeProduct(shapes, families, actual) : part.keyword;
            actuals.push(name);
            if (families[key].policies.contains(i)) {
                policies.set(i, itemPolicy(shapes, part, name));
            }
        }
        for (const slot of families[key].policies) {
            actuals.push(policies[slot]);
        }
        families[key].actuals = move(actuals);
    }
    return families[key].stem + families[key].parameters(false);
}

function memberGroups(
    shapes: Shapes,
    candidates: mut<Map<uint32, Product>>,
    blocked: mut<Set<uint32>>,
): Map<uint32, Members> {
    let members = new Map<uint32, Members>();
    for (const candidate of candidates) {
        let paths: string[] = [];
        for (const arg of candidate.value.sources) {
            paths.push(`${shapes.table.released.at(arg.position)}`);
        }
        members.set(candidate.key, new Members(paths.join(",")));
    }
    const definitions: borrow<Definitions> = shapes.table.definitions;
    for (let i: uint32 = 0; i < shapes.program.instances(); i += 1) {
        if (!shapes.selected.facts.index.body(i)) {
            continue;
        }
        const body = shapes.selected.body(i, new Host());
        const owner = body.definition.owner;
        if (owner === null || blocked.contains(owner.position)) {
            continue;
        }
        if (!candidates.containsKey(owner.position)) {
            continue;
        }
        const id = new Id<InstanceKey>(i);
        const group = memberConvention(shapes, body, definitions.groups.routine(id).position);
        if (rowCount(body.definition.actuals) !== 0) {
            blocked.insert(owner.position);
            continue;
        }
        if (is<ConstructorBody>(body.form)) {
            if (members[owner.position].constructorGroup !== "") {
                blocked.insert(owner.position);
                continue;
            }
            members[owner.position].constructorGroup = group;
        } else {
            const source = shapes.program.instance(id).origin.node;
            if (
                !is<Ordinary>(body.form) ||
                body.signature.receiver === null ||
                !candidates[owner.position].member(
                    shapes.program,
                    definitions,
                    definitions.result(id),
                    body.signature.result.type,
                )
            ) {
                blocked.insert(owner.position);
                continue;
            }
            members[owner.position].methods.set(source.position, group);
        }
        for (let j: uint32 = 0; j < rowCount(body.bindings); j += 1) {
            const ref = new BindingRef(body.owner, j);
            const open = definitions.binding(id, ref);
            if (
                open !== null &&
                !candidates[owner.position].member(shapes.program, definitions, open, body.binding(ref).type)
            ) {
                blocked.insert(owner.position);
                break;
            }
        }
    }
    return move(members);
}

function compatible(leaders: mut<Map<uint32, Members>>, next: Members, type: uint32): uint32 | null {
    let owners: uint32[] = [];
    for (const leader of leaders) {
        owners.push(leader.key);
    }
    for (const owner of owners) {
        if (leaders[owner].join(next)) {
            return owner;
        }
    }
    let first = new Members(next.releases);
    first.constructorGroup = next.constructorGroup;
    first.join(next);
    leaders.set(type, move(first));
    return null;
}

function productsOf(shapes: Shapes, products: TypeId[]): Map<uint32, Product> {
    let blocked = new Set<uint32>();
    // Reconsider members when a loader constraint removes a use. Only
    // surviving, varying arguments participate in the next load graph.
    while (true) {
        let families = groupProducts(shapes, products, blocked);
        const cycles = circularApplications(shapes, families);
        if (cycles.len() === 0) {
            return move(families);
        }
        for (const key of cycles) {
            blocked.insert(key);
        }
    }
}

function groupProducts(shapes: Shapes, products: TypeId[], blocked: mut<Set<uint32>>): Map<uint32, Product> {
    let shared = new Set<uint32>();
    const groups: borrow<Representatives> = shapes.table.definitions.groups;
    for (const type of products) {
        const primary = groups.layout(type).position;
        if (type.position !== primary) {
            shared.insert(primary);
        }
    }
    let candidates = new Map<uint32, Product>();
    if (shared.len() === 0) {
        return move(candidates);
    }
    for (const type of products) {
        const primary = groups.layout(type).position;
        if (shared.contains(primary)) {
            let product = application(shapes, type, primary);
            if (product !== null) {
                candidates.set(type.position, move(product));
            }
        }
    }
    const members = memberGroups(shapes, candidates, blocked);
    let leaders = new Map<uint32, Map<uint32, Members>>();
    let result = new Map<uint32, Product>();
    for (const type of products) {
        if (blocked.contains(type.position) || !candidates.containsKey(type.position)) {
            continue;
        }
        const group = groups.layout(type).position;
        if (!leaders.containsKey(group)) {
            leaders.set(group, new Map<uint32, Members>());
        }
        const leader = compatible(leaders[group], members[type.position], type.position);
        if (leader === null) {
            continue;
        }
        if (!result.containsKey(leader)) {
            let first = candidates.remove(leader);
            if (first === null) {
                throw new Error("Missing selected product representative");
            }
            first.primary = leader;
            result.set(leader, move(first));
        }
        let next = candidates.remove(type.position);
        if (next === null) {
            throw new Error("Missing selected product application");
        }
        next.primary = leader;
        result.set(type.position, move(next));
    }
    refineProducts(shapes, result);
    fixArguments(result);
    return move(result);
}

function refineProducts(shapes: Shapes, families: mut<Map<uint32, Product>>): void {
    let dependencies = false;
    for (const family of families) {
        dependencies = dependencies || family.value.links.len() !== 0;
    }
    if (!dependencies) {
        return;
    }
    let keys = zeros(shapes.program.types.count());
    for (let i: uint32 = 0; i < keys.count(); i += 1) {
        keys.replace(i, families.containsKey(i) ? families[i].primary : i);
    }
    const groups = shapes.table.definitions.refine(
        keys,
        zeros(shapes.program.instances()),
        zeros(shapes.program.types.count()),
        zeros(shapes.program.instances()),
    );
    let shared = new Set<uint32>();
    let owners: uint32[] = [];
    for (const family of families) {
        const leader = groups.layout(new Id<TypeRow>(family.key)).position;
        owners.push(family.key);
        if (leader !== family.key) {
            shared.insert(leader);
        }
    }
    for (const owner of owners) {
        const leader = groups.layout(new Id<TypeRow>(owner)).position;
        if (!shared.contains(leader)) {
            families.remove(owner);
        } else {
            families[owner].primary = leader;
        }
    }
    linkPolicies(shapes.program, shapes.table.definitions, families, owners);
}
