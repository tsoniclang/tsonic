// The call of a native operation with the parameters of its class: static ref T N5<H, T>(Allocation<H, T> a0).
import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import { classSubject } from "@program/targets/parameters/subject";
import { kindVoid } from "@types/domains/domains";
import { ClassType, type TypeId } from "@types/rows/type-rows";
import { NativeParameter, Scopes, Written } from "../layout/scopes.js";
import type { Shapes } from "../layout/size.js";
import { slotType } from "../layout/typing.js";
import { Adapter, Transport } from "../tree/binding.js";
import { Type } from "../tree/type.js";

export function uniformAdapter(shapes: Shapes, row: External, id: uint32, closed: Adapter): Adapter {
    const program: borrow<Program> = shapes.program;
    const owner = row.application.owner;
    const pattern = row.pattern;
    if (owner === null || pattern === null) {
        throw new Error("A shared native operation needs its class");
    }
    const names = parameters(program, owner);
    let scopes = new Scopes();
    let given: NativeParameter[] = [];
    for (let i: uint32 = 0; i < names.len(); i += 1) {
        given.push(new NativeParameter(names[i], "", "", program.types.nominalOwner(owner).position, i));
    }
    scopes.open(classSubject(program, owner), move(given));
    const home = closedName(slotType(shapes, null, new Written(null, owner, 0)).keyword) + "<" + names.join(", ") + ">";
    const signature = row.signature;
    const content = signature.content;
    let output = row.constructs()
        ? new Type(home)
        : slotType(shapes, scopes, new Written(program.types.resultType(pattern), signature.result, 0));
    if (!content.owned() && !program.types.kind(signature.result).same(kindVoid)) {
        output.address = true;
        output.refReturn = "ref ";
    }
    let adapter = new Adapter(
        id,
        row.constructs() ? "new " + home : closed.name,
        straight(output, ""),
        closed.fails,
        closed.executionMayFail,
    );
    adapter.access = closed.access;
    adapter.executor = closed.executor;
    adapter.nativeCaller = closed.nativeCaller;
    const offset: uint32 = signature.receiver ? 1 : 0;
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        const type =
            i < offset
                ? new Type(home)
                : slotType(
                      shapes,
                      scopes,
                      new Written(program.types.parameterType(pattern, i - offset), input.type, 0),
                  );
        adapter.inputs.push(straight(type, closed.inputs[i].mode));
    }
    adapter.parameters = move(names);
    return move(adapter);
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

function parameters(program: Program, owner: TypeId): string[] {
    const shape = program.types.at(owner).shape;
    let names: string[] = [];
    for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
        const type = is<ClassType>(shape) ? program.types.parameterAt(shape.declaration, i) : null;
        names.push((type === null ? null : program.rows.parameterName(type)) ?? `T${i + 1}`);
    }
    return move(names);
}
