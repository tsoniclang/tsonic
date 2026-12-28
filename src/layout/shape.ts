import { qualified } from "../selection/names.js";
import { distinct } from "../tree/item.js";
import { whole } from "@types/domains/integers";
import { numeric, floating } from "@types/domains/domains";
import type { Scalar } from "@types/domains/value";
import { Literal } from "../tree/expression.js";
import type { Selection } from "@program/targets/selection/selection";
import { Cleanup } from "@core/storage/layout";
import { zeros } from "@base/identity/uint32-vector";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import type { Field, ClassLayout } from "@core/storage/layout";
import { className } from "./platform.js";
import { Shapes, ShapeTable, separate, fits } from "./size.js";
import { identity, clrHandle, opaqueValue, fieldAt, fieldRun, ownStruct, inlineCount, nativeHandle, platformOwner } from "./class.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { type Kind, kindUnknown, produces, steps, kindNever, kindInterface, kindCallable, kindShared, kindWeak, kindAtomic, kindGuard, kindMutex, kindMap, kindSet, kindEntry, kindIndex, kindRegExp, kindMatch, kindPosition, kindUnion, kindString, kindArray, kindList, kindSlice, kindAbsence, kindError, kindVoid, kindBoolean, kindInt8, kindUInt8, kindInt16, kindUInt16, kindInt32, kindUInt32,
    kindInt64, kindUInt64, kindFloat16, kindBFloat16, kindFloat32, kindFloat64 } from "@types/domains/domains";
import { Type } from "../tree/type.js";

export function scalarLiteral(value: Scalar): Literal | null {
    const type = plainType(value.kind);
    if (type === null) return null;
    let literal = new Literal(type, value.bits.high, value.bits.low);
    const domain = numeric(value.kind);
    if (domain !== null && !floating(domain)) literal.digits = whole(value.bits, domain);
    return literal;
}

export function plainType(kind: Kind): Type | null {
    if (kind.same(kindUnknown)) return managedType();
    if (kind.same(kindInterface) || kind.same(kindCallable)) {
        let binding = new Type("Binding");
        binding.retained = true;
        return binding;
    }
    if (kind.same(kindIndex) || kind.same(kindEntry)) return new Type("uint");
    if (kind.same(kindRegExp)) return new Type("Pattern");
    if (kind.same(kindMatch)) return new Type("Hit");
    if (kind.same(kindPosition)) return new Type("Position");
    if (kind.same(kindString)) return new Type("Text");
    if (kind.same(kindAbsence)) return new Type("byte");
    if (kind.same(kindError)) return errorType();
    if (kind.same(kindVoid) || kind.same(kindNever)) return new Type("void");
    const name = scalarName(kind);
    if (name === null) return null;
    let type = new Type(name);
    type.scalar = true;
    return type;
}

export function scalarName(kind: Kind): string | null {
    if (kind.same(kindBoolean)) return "bool";
    if (kind.same(kindInt8)) return "sbyte";
    if (kind.same(kindUInt8)) return "byte";
    if (kind.same(kindInt16)) return "short";
    if (kind.same(kindUInt16)) return "ushort";
    if (kind.same(kindInt32)) return "int";
    if (kind.same(kindUInt32)) return "uint";
    if (kind.same(kindInt64)) return "long";
    if (kind.same(kindUInt64)) return "ulong";
    if (kind.same(kindFloat16)) return "global::System.Half";
    if (kind.same(kindBFloat16)) return "BFloat";
    if (kind.same(kindFloat32)) return "float";
    if (kind.same(kindFloat64)) return "double";
    return null;
}

export function blockKind(kind: Kind): boolean { return kind.same(kindArray) || kind.same(kindList); }

export function nativeBlock(shapes: Shapes, type: TypeId): boolean {
    const kind = shapes.program.types.kind(type);
    if (kind.same(kindShared) || kind.same(kindMutex) || kind.same(kindInterface) || kind.same(kindCallable)) {
        return shapes.selected.hasDuty(type) || shapes.table.platformEnd.at(type.position) !== 0;
    }
    return produces(kind) || kind.same(kindGuard) ||
        kind.same(kindMap) || kind.same(kindSet) || blockKind(kind);
}

// Use the selected closed payloads for function and interface values.
// An imported delegate without a closed construction can still own a target.
export function selectedPlain(shapes: Shapes, type: TypeId): Type | null {
    let value = plainType(shapes.program.types.kind(type));
    if (value !== null && value.keyword === "Binding") value.retained = nativeBlock(shapes, type);
    return value;
}

export function prepareShapes(program: Program, selected: Selection, owners: Map<uint32, string>, declarations: Map<string, string>): ShapeTable {
    let table = new ShapeTable(program, selected);
    let indices = zeros(program.types.count());
    let aggregates: Type[] = [];
    const shapes = new Shapes(program, table, selected, owners, declarations);
    let used = new Set<string>();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (!ownStruct(program, type) && !program.types.kind(type).same(kindUnion)) continue;
        aggregates.add(calculate(shapes, type, productName(shapes, type, used)));
        indices.replace(i, aggregates.count);
    }
    table.indices = move(indices);
    table.aggregates = move(aggregates);
    return move(table);
}

export function aggregateType(shapes: Shapes, type: TypeId): borrow<Type, shapes> {
    const index = shapes.table.indices.at(type.position);
    if (index === 0) throw new Error("Expected a closed aggregate layout");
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
    for (let at: uint32 = 0; at < todo.count; at += 1) {
        const part = todo[at];
        if (!seen.add(part.position)) continue;
        const kind = program.types.kind(part);
        if (!result.retained && separate(shapes, part)) result.retained = true;
        if (platformOwner(program, part)) {
            result.retained = true;
            result.moveOnly = true;
            break;
        }
        if (kind.same(kindArray)) {
            result.retained = true;
            todo.add(program.types.argument(part, 0));
            continue;
        }
        if (wide(shapes, part) || identity(program, part) || nativeBlock(shapes, part)) {
            result.retained = true;
            if (produces(kind) || identity(program, part) || blockKind(kind) || kind.same(kindMap) || kind.same(kindSet) ||
                kind.same(kindCallable) || kind.same(kindInterface) || kind.same(kindGuard)) result.moveOnly = true;
            if (result.moveOnly) break;
        } else if (kind.same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.memberCount(part); i += 1) todo.add(program.types.member(part, i));
        } else if (ownStruct(program, part)) {
            const fields = fieldRun(program, part);
            for (let i: uint32 = 0; i < fields.count; i += 1) {
                const field: Field = fieldAt(program, part, i);
                if (field.content.owned()) todo.add(field.type);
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
    return count !== null && !fits(shapes, program.types.argument(id, 0), count);
}

export function handleValue(shapes: Shapes, id: TypeId): Type | null {
    const program: borrow<Program> = shapes.program;
    if (clrHandle(program, id)) return managedType();
    if (opaqueValue(program, id)) {
        const row: borrow<ClassLayout | null> = program.classLayout(id);
        if (row === null) return null;
        const key = row.form.external;
        const external = key === null ? null : shapes.declarations.get(key);
        if (external !== null) {
            const name = qualified(external);
            if (name === null || program.types.argumentCount(id) !== 0) return null;
            return new Type("global::" + name);
        }
        const owner = shapes.owners.get(program.site(row.origin).module.position);
        if (owner === null) return null;
        const name = `${owner}.${className(row.name)}`;
        let args: string[] = [];
        for (let i: uint32 = 0; i < program.types.argumentCount(id); i += 1) {
            const part = elementType(shapes, program.types.argument(id, i));
            if (part === null || part.view || part.storage() || part.keyword === "void") return null;
            args.add(part.keyword);
        }
        return new Type(args.count === 0 ? name : name + "<" + args.join(", ") + ">");
    }
    const count = inlineCount(program, id);
    if (count === null && (!nativeHandle(program, id) || program.types.argumentCount(id) !== 1)) return null;
    const row: borrow<ClassLayout | null> = program.classLayout(id);
    if (row === null) return null;
    const arg = program.types.argument(id, 0);
    const item = elementType(shapes, arg);
    if ((row.form.runtime ?? "") === "pointer.Pointer" && item !== null) {
        return new Type(`RawAddress<${item.keyword}>`);
    }
    if (item === null || (item.storage() && !backedElement(program, arg, item)) || item.view || item.keyword === "void" || is<Cleanup>(program.cleanup(arg))) return null;
    const owner = shapes.owners.get(program.site(row.origin).module.position);
    if (owner === null) return null;
    const storage = count === null ? "" : wide(shapes, id) ? `, ${item.keyword}[]` : `, V${count}<${item.keyword}>`;
    let result = new Type(`${owner}.${className(row.name)}<${item.keyword}${storage}>`);
    result.retained = wide(shapes, id);
    result.smallElement = item.small();
    return result;
}

// A file provider can keep an unmanaged descriptor only when its
// complete physical value has a duplicate and release implementation.
export function backedElement(program: Program, id: TypeId, type: Type): boolean {
    if (program.types.kind(id).same(kindArray)) return type.policy === null;
    return ownStruct(program, id) && type.copyMethod() && !type.indirect && type.handle === "";
}

export function foreignType(): Type {
    let type = new Type("Foreign");
    type.moveOnly = true;
    type.retained = true;
    return type;
}

function elementType(shapes: Shapes, type: TypeId): Type | null {
    const program: borrow<Program> = shapes.program;
    const kind = program.types.kind(type);
    if (kind.same(kindNever)) return new Type("byte");
    let part = selectedPlain(shapes, type) ?? handleValue(shapes, type) ?? taskType(shapes, type) ?? handleType(shapes, type) ?? sequenceType(shapes, type) ?? tableType(shapes, type);
    if (part === null && platformOwner(program, type)) part = foreignType();
    if (part === null) {
        if (!ownStruct(program, type) && !kind.same(kindUnion)) return null;
        part = identity(program, type) ? new Type("Owner") : aggregateType(shapes, type);
        part.indirect = identity(program, type);
    }
    // A zero-filled matrix duplicates independently allocated zero rows.
    if (kind.same(kindArray) && part.policy === null) return part;
    if (wide(shapes, type)) part.policy = type.position;
    if (part.handle === "" && (part.block || part.table || !part.copyMethod() ||
        (plainType(kind) === null && is<Cleanup>(program.cleanup(type))))) part.policy = type.position;
    return part;
}

function policy(part: Type): string {
    const id = part.policy;
    if (id !== null && part.handle === "") return `M0.R${id}`;
    if (part.storage()) return `StoredItems<${part.keyword}>`;
    return `PlainItems<${part.keyword}>`;
}

export function storage(shapes: Shapes, type: TypeId): boolean {
    const program: borrow<Program> = shapes.program;
    if (wide(shapes, type) || nativeBlock(shapes, type) || identity(program, type) || platformOwner(program, type)) return true;
    if (!ownStruct(program, type) && !program.types.kind(type).same(kindUnion)) return false;
    return aggregateType(shapes, type).retained;
}

export function taskType(shapes: Shapes, type: TypeId): Type | null {
    const program: borrow<Program> = shapes.program;
    if (!produces(program.types.kind(type))) return null;
    const inner = program.types.argument(type, 0);
    const kind = program.types.kind(inner);
    const part = kind.same(kindVoid) || kind.same(kindNever) ? new Type("Unit") : elementType(shapes, inner);
    if (part === null || part.handle === "Guard") return null;
    const release = policy(part);
    const args = `${part.keyword}, ${release}`;
    const generator = steps(program.types.kind(type));
    let result = new Type(generator ? `Cursor<${part.keyword}>` : `Job<${args}>`);
    result.runner = generator ? `Producer<${args}>` : `Execution<${args}>`;
    if (generator) { result.item = part.keyword; result.itemPolicy = release; }
    result.policy = part.handle === "" ? part.policy : null;
    result.retained = true;
    result.moveOnly = true;
    result.textElement = part.keyword === "Text" || part.textElement;
    result.smallElement = part.small() || part.smallElement;
    result.elementHandle = part.handle;
    return result;
}

export function sequenceType(shapes: Shapes, type: TypeId): Type | null {
    return sequenceStorage(shapes, type, false);
}

// An imported array owns a backing block until the public call returns.
export function sequenceStorage(shapes: Shapes, type: TypeId, backing: boolean): Type | null {
    const program: borrow<Program> = shapes.program;
    const kind = program.types.kind(type);
    if (!blockKind(kind) && !kind.same(kindSlice)) return null;
    const element = program.types.argument(type, 0);
    const part = elementType(shapes, element);
    if (part === null || part.handle === "Guard" || part.keyword === "void") return null;
    const view = kind.same(kindSlice) && !backing;
    const text = part.keyword === "Text";
    const count = kind.same(kindArray) ? program.types.size(program.types.extent(type)) : null;
    const storage = count !== null && shapes.table.placement.at(type.position) === 0 &&
        (shapes.table.addressed.inline.has(type.position) || fits(shapes, element, count)) ? `V${count}<${part.keyword}>` : "";
    const tracked = shapes.selected.hasDuty(element) || shapes.table.platformEnd.at(element.position) !== 0 ||
        (part.storage() && (part.inlineStorage.isEmpty || part.ownsElements()));
    const block = storage.isEmpty ? `ListBlock<${part.keyword}, ${policy(part)}>` :
        count !== null && count !== 0 && tracked ? `OwnedFixed<${part.keyword}, ${storage}, ${policy(part)}>` : `Fixed<${part.keyword}, ${storage}>`;
    let result = new Type(view ? `Slice<${part.keyword}>` : block);
    result.inlineStorage = storage;
    result.emptyArray = count !== null && count === 0;
    result.policy = part.handle === "" ? part.policy : null;
    result.textElement = text || part.textElement;
    result.elementHandle = part.handle === "" ? part.elementHandle : part.handle;
    result.retainedElement = part.storage();
    result.block = !view;
    result.view = view;
    result.viewItem = part.keyword;
    result.smallElement = part.small() || part.smallElement;
    return result;
}

// Every arm uses the same representation here as it has in an ordinary slot.
export function armType(shapes: Shapes, arm: TypeId): Type {
    const program: borrow<Program> = shapes.program;
    if (platformOwner(program, arm)) return foreignType();
    const plain = selectedPlain(shapes, arm) ?? handleValue(shapes, arm);
    if (plain !== null) return plain;
    return taskType(shapes, arm) ?? handleType(shapes, arm) ?? sequenceType(shapes, arm) ?? tableType(shapes, arm) ??
        aggregateType(shapes, arm);
}

export function movableOnly(shapes: Shapes, type: TypeId): boolean {
    return !armType(shapes, type).copyMethod();
}

export function tableType(shapes: Shapes, type: TypeId): Type | null {
    const program: borrow<Program> = shapes.program;
    const kind = program.types.kind(type);
    if (!kind.same(kindMap) && !kind.same(kindSet)) return null;
    const key = plainType(program.types.kind(program.types.argument(type, 0)));
    const value = kind.same(kindSet) ? new Type("byte") : elementType(shapes, program.types.argument(type, 1));
    if (key === null || value === null || value.handle === "Guard" || value.keyword === "void") return null;
    const text = key.keyword === "Text";
    const keys = text ? "TextKey" : `ScalarKey<${key.keyword}>`;
    const items = policy(value);
    let result = new Type(`MapBlock<${key.keyword}, ${value.keyword}, ${keys}, ${items}>`);
    result.policy = value.handle === "" ? value.policy : null;
    result.elementHandle = value.handle;
    result.retainedElement = value.storage();
    result.textElement = value.keyword === "Text" || value.textElement;
    result.table = true;
    result.textKey = text;
    result.smallElement = value.small() || value.smallElement;
    return result;
}

function handleName(kind: Kind): string {
    if (kind.same(kindShared)) return "Shared";
    if (kind.same(kindWeak)) return "Weak";
    if (kind.same(kindAtomic)) return "Atomic";
    if (kind.same(kindMutex)) return "Mutex";
    if (kind.same(kindGuard)) return "Guard";
    return "";
}

export function handleType(shapes: Shapes, type: TypeId): Type | null {
    const program: borrow<Program> = shapes.program;
    const kind = program.types.kind(type);
    const name = handleName(kind);
    if (name === "") return null;
    const inner = program.types.argument(type, 0);
    const part = elementType(shapes, inner);
    if (part === null || part.keyword === "void") return null;
    if (kind.same(kindAtomic)) {
        const word = part.keyword === "long" || part.keyword === "ulong" ? "long" : "int";
        const cell = `global::System.Runtime.CompilerServices.StrongBox<${word}>`;
        let atomic = new Type(`global::System.ValueTuple<${cell}>`);
        atomic.handle = name;
        atomic.atomic = part.keyword;
        return atomic;
    }
    const text = part.keyword === "Text";
    const items = policy(part);
    const retained = nativeBlock(shapes, type);
    const policyArgument = kind.same(kindWeak) || (retained && !kind.same(kindGuard));
    const argument = policyArgument ? `${part.keyword}, ${items}` : part.keyword;
    let result = new Type(`${name}<${argument}>`);
    result.handle = name;
    result.retained = retained;
    result.policy = part.policy;
    result.retainedElement = part.storage();
    result.smallElement = part.small();
    result.textElement = text || part.textElement;
    return result;
}

export function errorType(): Type {
    return new Type("ErrorValue");
}

export function managedType(): Type {
    return new Type("Managed");
}

function productName(shapes: Shapes, id: TypeId, taken: mut<Set<string>>): string {
    const row = shapes.program.classLayout(id);
    const alias = shapes.selected.names.alias(id);
    const source = row !== null ? row.name : alias !== null && !shapes.program.types.kind(id).same(kindUnion) ? alias.name : "";
    const name = source.isEmpty ? `T${id.position}` : source;
    if (productScope.contains(" " + name + " ")) taken.add(name);
    return distinct(className(name), taken);
}

// Zero-arity declarations and unqualified platform types used in the
// generated namespace. A product also occurs inside Payload and Fields.
const productScope = " M0 Start Data Messages RawLayouts RawStorage RawAddress ExportCalls NativeSymbols Payload Storage Fields SavedReport ProcessCells LocalEndpoint Slots " +
    "Arrays Background Binding BorrowedRange Bounds Capacity Closed Count ErrorValue Events Fault FixedViews Flow Foreign Frame Gate " +
    "Hit Host ListOps Loan Loop Managed ManagedArrays MapRead Number NumberText Owner Pattern PatternData PatternProgram PatternSets " +
    "Pending PendingAction Place Position ReferenceHandles SmallFloat Text TextArrays TextKey Uncaught Unicode UnionLoan Unit " +
    "Action ArgumentException ArgumentNullException ArgumentOutOfRangeException Array BFloat BigInteger BinaryPrimitives BitConverter " +
    "BitOperations CancellationToken Console Convert CultureInfo Encoding Environment Exception HashCode Interlocked InvalidOperationException " +
    "Math MethodImplOptions Monitor NumberStyles ObjectDisposedException OperationStatus OverflowException Range Rune Stopwatch " +
    "StringComparer StringComparison SynchronizationContext System Task TaskContinuationOptions TaskCreationOptions TaskScheduler " +
    "Thread Tsonic Type ValueTask Volatile ";
