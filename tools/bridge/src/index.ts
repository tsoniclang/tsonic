import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import { neverFails } from "@core/bodies/verified";
import { type uint32, type owned, type borrow, type mut, move, invalidRange, isUint32 } from "@platform/core";
import { type List, appendRow, createList } from "@platform/list";
import { roleFailureHost } from "@source/facts";
import type { Program } from "@program/rows/program";
import { textOfType } from "@program/types/type-text";
import type { PassingMode, TypeId, TypeRow } from "@types/rows/type-rows";
import {
    type Kind,
    kindBoolean,
    kindString,
    kindUInt8,
    kindUInt16,
    kindUInt32,
    kindUInt64,
    kindInt8,
    kindInt16,
    kindInt32,
    kindInt64,
    kindFloat32,
    kindFloat64,
    kindList,
    kindSlice,
    kindArray,
    kindVoid,
    kindAbsence,
    kindRecord,
    kindUnion,
    kindNominal,
    kindNever,
    kindTask,
    kindCallable,
} from "@types/domains/domains";

function mode(access: PassingMode): string {
    if (access.mutable()) {
        return "mut";
    }
    return access.owned() ? "owned" : "read";
}

function family(kind: Kind): string {
    if (kind.same(kindBoolean)) {
        return "boolean";
    }
    if (kind.same(kindString)) {
        return "string";
    }
    if (kind.same(kindUInt8)) {
        return "uint8";
    }
    if (kind.same(kindUInt16)) {
        return "uint16";
    }
    if (kind.same(kindUInt32)) {
        return "uint32";
    }
    if (kind.same(kindUInt64)) {
        return "uint64";
    }
    if (kind.same(kindInt8)) {
        return "int8";
    }
    if (kind.same(kindInt16)) {
        return "int16";
    }
    if (kind.same(kindInt32)) {
        return "int32";
    }
    if (kind.same(kindInt64)) {
        return "int64";
    }
    if (kind.same(kindFloat32)) {
        return "float32";
    }
    if (kind.same(kindFloat64)) {
        return "float64";
    }
    if (kind.same(kindList)) {
        return "list";
    }
    if (kind.same(kindSlice)) {
        return "slice";
    }
    if (kind.same(kindArray)) {
        return "fixed";
    }
    if (kind.same(kindRecord)) {
        return "record";
    }
    if (kind.same(kindUnion)) {
        return "union";
    }
    if (kind.same(kindNominal)) {
        return "nominal";
    }
    if (kind.same(kindAbsence)) {
        return "null";
    }
    if (kind.same(kindVoid)) {
        return "void";
    }
    if (kind.same(kindNever)) {
        return "never";
    }
    if (kind.same(kindTask)) {
        return "task";
    }
    if (kind.same(kindCallable)) {
        return "callback";
    }
    return "unsupported";
}

export class Part {
    readonly name: string;
    readonly type: uint32;
    readonly mode: string;
    readonly restricted: boolean;

    constructor(name: string, type: TypeId, passing: string, restricted: boolean) {
        this.name = name;
        this.type = type.position;
        this.mode = passing;
        this.restricted = restricted;
    }
}

export class Shape {
    readonly id: uint32;
    readonly family: string;
    readonly label: string;
    readonly open: boolean;
    readonly implicit: boolean;
    readonly parts: List<Part>;
    readonly extent: uint32 | null;

    constructor(program: Program, type: TypeId, parts: owned<List<Part>>, extent: uint32 | null) {
        this.id = type.position;
        this.family = family(program.types.kind(type));
        this.label = textOfType(program, type);
        this.open = program.types.open(type);
        this.implicit = !this.open && program.types.kind(type).same(kindNominal) && program.implicit(type);
        this.parts = move(parts);
        this.extent = extent;
    }
}

function fields(program: Program, type: TypeId, parts: mut<List<Part>>): void {
    const run = program.fieldsOf(type);
    if (run === null) {
        return;
    }
    for (let i: uint32 = 0; i < run.count; i += 1) {
        const field = program.field(program.at(run, i));
        appendRow(parts, new Part(field.name, field.type, mode(field.content), field.restricted));
    }
}

export function checkedShape(program: Program, index: uint32): Shape {
    if (!isUint32(index) || index >= program.types.count()) {
        invalidRange("Invalid type index");
    }
    const type = new Id<TypeRow>(index);
    const kind = program.types.kind(type);
    let parts = createList<Part>();
    let extent: uint32 | null = null;
    if (kind.same(kindRecord) || kind.same(kindNominal)) {
        fields(program, type, parts);
    } else if (kind.same(kindUnion)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            appendRow(parts, new Part("", program.types.member(type, i), "owned", false));
        }
    } else if (kind.same(kindArray) || kind.same(kindSlice) || kind.same(kindList)) {
        appendRow(parts, new Part("", program.types.argument(type, 0), "owned", false));
        if (kind.same(kindArray)) {
            extent = program.types.size(program.types.extent(type));
        }
    }
    return new Shape(program, type, move(parts), extent);
}

export class Operation {
    readonly module: string;
    readonly instance: string;
    readonly name: string;
    readonly source: uint32;
    readonly body: uint32;
    readonly fails: boolean;
    readonly inputs: List<Part>;
    readonly result: Part;
    readonly receiver: boolean;

    constructor(program: Program, position: uint32) {
        const entry = program.entry(position);
        const root = program.module(entry.root);
        const body = program.instance(entry.instance);
        const signature = body.signature;
        const slots: borrow<Body> = body.code.body;
        let inputs = createList<Part>();
        for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
            const input = program.input(program.at(signature.inputs, i));
            const spelling = slots.slot(slots.at(slots.inputs, i)).name;
            const name = spelling === null ? "" : (spelling.text ?? "");
            appendRow(inputs, new Part(name, input.type, mode(input.content), false));
        }
        this.module = root.name;
        this.instance = root.packageInstance;
        this.name = entry.name;
        this.source = body.module.position;
        this.body = entry.instance.position;
        this.fails = !body.code.effect().same(neverFails);
        this.receiver = signature.receiver;
        this.inputs = move(inputs);
        this.result = new Part("", signature.result, mode(signature.content), false);
    }
}

export function checkedOperations(program: Program): List<Operation> {
    let result = createList<Operation>();
    for (let i: uint32 = 0; i < program.entries(); i += 1) {
        appendRow(result, new Operation(program, i));
    }
    return move(result);
}

export class NamedShape {
    readonly module: string;
    readonly instance: string;
    readonly name: string;
    readonly type: uint32;

    constructor(module: string, instance: string, name: string, type: uint32) {
        this.module = module;
        this.instance = instance;
        this.name = name;
        this.type = type;
    }
}

export function checkedAliases(program: Program): List<NamedShape> {
    let result = createList<NamedShape>();
    for (let i: uint32 = 0; i < program.aliases(); i += 1) {
        const alias = program.alias(i);
        const root = program.module(alias.root);
        appendRow(result, new NamedShape(root.name, root.packageInstance, alias.name, alias.type.position));
    }
    return move(result);
}

export class CheckedRole {
    readonly key: string;
    readonly inputs: List<uint32>;
    readonly result: uint32;

    constructor(key: string, inputs: owned<List<uint32>>, result: uint32) {
        this.key = key;
        this.inputs = move(inputs);
        this.result = result;
    }
}

// A driver slot never shifts a public entry position.
export function checkedRoles(program: Program): List<CheckedRole> {
    let roles = createList<CheckedRole>();
    const id = program.driverRoots.host;
    if (id !== null) {
        const external = program.external(id);
        if (!roleFailureHost.same(external.rules.effects.runtime)) {
            invalidRange("Unverified failure host");
        }
        const signature = external.signature;
        let inputs = createList<uint32>();
        for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
            appendRow(inputs, program.input(program.at(signature.inputs, i)).type.position);
        }
        appendRow(roles, new CheckedRole(roleFailureHost.key, move(inputs), signature.result.position));
    }
    return move(roles);
}
