// The call of a native operation with the parameters of its class or its own: static ref T N5<H, T>(Allocation<H, T> a0).
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { kindVoid } from "@types/domains/domains";
import { type TypeId, Variable } from "@types/rows/type-rows";
import { parametersOf } from "../layout/generic/operation.js";
import { NativeParameter } from "../layout/generic/heads.js";
import { payloadOf, Root, Scopes, Written } from "../layout/scopes.js";
import type { Shapes } from "../layout/size.js";
import { armType, clrName, slotType, structName } from "../layout/typing.js";
import { Adapter, Transport } from "../tree/binding.js";
import { Type } from "../tree/type.js";

export function uniformAdapter(shapes: Shapes, row: External, id: uint32, closed: Adapter): Adapter {
    const program: borrow<Program> = shapes.program;
    const owner = row.application.owner;
    const pattern = row.pattern;
    if (pattern === null) {
        throw new Error("A shared native operation needs its declaration");
    }
    const parameters = owner === null ? functionParameters(program, pattern, row) : classParameters(program, owner);
    let names: string[] = [];
    let root = new Root(owner === null ? null : program.types.nominalOwner(owner), null, null, "");
    for (let i: uint32 = 0; i < parameters.len(); i += 1) {
        const name = program.parameterName(parameters[i]) ?? `T${i + 1}`;
        root.native.push(new NativeParameter(name, parameters[i], false));
        names.push(name);
    }
    let scopes = new Scopes(move(root));
    const given = `<${names.join(", ")}>`;
    const home = owner === null ? "" : clrName(shapes, owner) + given;
    const own = owner === null ? null : ownerSlot(armType(shapes, owner), home);
    const signature = row.signature;
    const content = signature.content;
    let output =
        row.constructs() && own !== null
            ? own
            : crossing(shapes, scopes, program.types.resultType(pattern), closed.result);
    if (!content.owned() && !program.types.kind(signature.result).same(kindVoid)) {
        let place = output.type;
        place.address = true;
        place.refReturn = "ref ";
        output = straight(place, output.mode);
    }
    let adapter = new Adapter(
        id,
        row.constructs() ? "new " + home : owner === null ? closedName(closed.name) + given : closed.name,
        output,
        closed.fails,
        closed.executionMayFail,
    );
    adapter.access = closed.access;
    adapter.executor = closed.executor;
    adapter.nativeCaller = closed.nativeCaller;
    const offset: uint32 = signature.receiver ? 1 : 0;
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const given = closed.inputs[i];
        let input = own;
        if (input === null || i >= offset) {
            input = crossing(shapes, scopes, program.types.parameterType(pattern, i - offset), given);
        }
        input.mode = given.mode;
        input.byReference = given.byReference;
        adapter.inputs.push(input);
    }
    adapter.parameters = move(names);
    return move(adapter);
}

// The object of a class of .NET. One with an end lies behind Foreign: a0.As<Reservation<H, T>>().
function ownerSlot(closed: Type, home: string): Transport {
    if (!closed.foreign()) {
        return straight(new Type(home), "");
    }
    const type = closed.foreignValue ? closed.named(`global::Tsonic.Runtime.ForeignValue<${home}>`) : closed;
    return new Transport(type, type, 0, home);
}

// A type without a parameter crosses as in every other call. The value of a parameter crosses as it lies in its slot, and
// so does an object of .NET without an end.
function crossing(shapes: Shapes, scopes: mut<Scopes>, pattern: TypeId, closed: Transport): Transport {
    const program: borrow<Program> = shapes.program;
    if (!program.types.open(pattern)) {
        return closed;
    }
    const written = new Written(pattern, 0);
    const type = slotType(shapes, scopes, written);
    const payload = payloadOf(program, written);
    const item = payload === null ? type : slotType(shapes, scopes, payload);
    if (item.foreign()) {
        const name = structName(shapes, scopes, payload ?? written);
        return new Transport(type, item, closed.armIndex, name);
    }
    return payload === null || item.variable
        ? straight(type, "")
        : new Transport(type, item, closed.armIndex, item.keyword);
}

// The value crosses as it lies in its slot.
function straight(type: Type, mode: string): Transport {
    let slot = new Transport(type, type, 0, type.keyword);
    slot.conversion = "Descriptor";
    slot.mode = mode;
    return slot;
}

function closedName(name: string): string {
    const at = name.find("<");
    return at === null ? name : name.slice(name.start(), at);
}

function classParameters(program: Program, owner: TypeId): TypeId[] {
    const own = program.types.nominalOwner(owner);
    let result: TypeId[] = [];
    for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
        const parameter = program.types.parameterAt(own, i);
        if (parameter === null) {
            throw new Error("A class of .NET without its parameter");
        }
        result.push(parameter);
    }
    return move(result);
}

// In the order of their declaration. Each of them stands in the signature.
function functionParameters(program: Program, pattern: TypeId, row: External): TypeId[] {
    let places = new Map<uint32, TypeId>();
    for (let i: uint32 = 0; i <= row.signature.inputs.count; i += 1) {
        const type =
            i === row.signature.inputs.count
                ? program.types.resultType(pattern)
                : program.types.parameterType(pattern, i);
        for (const parameter of parametersOf(program, type)) {
            const shape = program.types.at(parameter).shape;
            if (is<Variable>(shape)) {
                places.set(shape.position, parameter);
            }
        }
    }
    let result: TypeId[] = [];
    for (let i: uint32 = 0; i < places.len(); i += 1) {
        const parameter = places.get(i);
        if (parameter === null) {
            throw new Error("A function of .NET without its parameter");
        }
        result.push(parameter);
    }
    return move(result);
}
