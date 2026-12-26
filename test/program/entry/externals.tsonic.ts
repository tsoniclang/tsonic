import { Id } from "../../../src/base/identity/id.js";
import { CallableConstant, type Constant } from "../../../src/core/storage/constant.js";
import { ExternalKey } from "../../../src/core/storage/key.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";
import { type borrow, Error, is, type uint32 } from "../../../src/platform/core.js";
import type { External } from "../../../src/program/rows/boundary.js";
import type { Program } from "../../../src/program/rows/program.js";
import { textOfType } from "../../../src/program/types/type-text.js";

function at(program: Program, position: uint32): borrow<External, program> { return program.rows.externals.at(new Id<ExternalKey>(position)); }

export function externalCount(program: Program): uint32 { return program.rows.externals.count(); }
export function externalName(program: Program, position: uint32): string { return at(program, position).name; }
export function externalLink(program: Program, position: uint32): string { return at(program, position).rules.id; }
export function externalOwner(program: Program, position: uint32): string | null {
    const owner = at(program, position).application.owner;
    return owner === null ? null : textOfType(program, owner);
}
export function argumentCount(program: Program, position: uint32): uint32 { return at(program, position).application.actuals.count; }
export function argumentText(program: Program, position: uint32, slot: uint32): string {
    return textOfType(program, program.rows.pool.at(at(program, position).application.actuals, slot));
}
export function inputCount(program: Program, position: uint32): uint32 { return at(program, position).signature.inputs.count; }
export function inputText(program: Program, position: uint32, slot: uint32): string {
    return textOfType(program, program.rows.inputs.at(program.rows.pool.at(at(program, position).signature.inputs, slot)).type);
}
export function resultText(program: Program, position: uint32): string { return textOfType(program, at(program, position).signature.result); }
export function externalEnds(program: Program, position: uint32): boolean { return at(program, position).rules.effects.ends ?? true; }

// How many function values name the operation.
export function valueCount(program: Program, position: uint32): uint32 {
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < program.rows.constants.count(); i += 1) {
        const row = program.rows.constants.at(new Id<Constant>(i));
        if (!is<CallableConstant>(row)) continue;
        const target = row.target;
        if (is<Id<ExternalKey>>(target) && target.position === position) count += 1;
    }
    return count;
}

export function closedType(program: Program, name: string): uint32 {
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (!program.types.open(type) && !program.types.at(type).patterned && textOfType(program, type) === name) return i;
    }
    throw new Error("Missing closed type");
}

export function instanceCount(program: Program): uint32 { return program.rows.instances.count(); }

export function canSend(program: Program, position: uint32): boolean {
    return program.sendable(new Id<TypeRow>(position));
}

export function canShare(program: Program, position: uint32): boolean {
    return program.shareable(new Id<TypeRow>(position));
}
