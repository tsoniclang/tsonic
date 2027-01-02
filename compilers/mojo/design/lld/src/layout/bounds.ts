import type { Groups } from "@program/targets/needs/groups";
/** [lld] What a generic class or function asks of its parameters, and where a method names a condition. Only applications and unions can contribute nested storage arguments. A callable signature is not a list of stored values. */
import type { Definitions } from "@program/targets/definitions";
import { design } from "../../design.js";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceId } from "@core/storage/key";
import { type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { type TypeId } from "@types/rows/type-rows";
import { type Generics } from "./generic.js";
import type { Layout } from "./layout.js";

/** [lld] What Mojo may do with a value of this type: 0 only move it, 1 also end it, 3 also copy it without a word. */
export function powers(program: Program, layout: Layout, type: TypeId): uint32 {
    design();
}

/** [lld] Derive the admissible storage powers from the declared ranges and open positions. Read the corresponding body obligations from shared. */
export class BoundInputs {
    readonly source: borrow<Definitions, source>;
    readonly generics: borrow<Generics, generics>;
    readonly groups: borrow<Groups, groups>;
    readonly members: borrow<Uint32Vector, members>;
    readonly opened: borrow<Uint32Vector, opened>;

    constructor(
        source: Definitions,
        generics: Generics,
        groups: Groups,
        members: Uint32Vector,
        opened: Uint32Vector,
    ) {
        design();
    }
}

/** [lld] A method on the shared struct. */
export function memberBody(members: Uint32Vector, id: InstanceId): boolean {
    design();
}

/** [lld] The declaration supplies the open positions for every group. */
export function openBody(opened: Uint32Vector, groups: Groups, id: InstanceId): boolean {
    design();
}

/** [lld] What a generic class or function asks of its parameters. Each value moves, and a copy goes through copyany, so the only question is whether Mojo may end the value by itself. */
export class Bounds {
    constructor(program: Program, layout: Layout, defined: Uint32Vector, generics: Generics, source: Definitions) {
        design();
    }

    has(program: Program, source: Definitions, type: TypeId): boolean {
        design();
    }

    floor(program: Program, source: Definitions, type: TypeId, position: uint32): uint32 {
        design();
    }

    ended(first: InstanceId, position: uint32): boolean {
        design();
    }

    /** [lld] The bodies follow the classes, and both follow the groups. A native list clear ends the element even when the only mention of its type is through a field. Require its owned parameters to support that end only when no explicit release is planned. */
    settle(this: mut<Bounds>, program: Program, layout: Layout, families: BoundInputs): void {
        design();
    }
}

/** [lld] Whether the record owns a value of this parameter of its declaration. */
export function recordOwns(
    program: Program,
    generics: Generics,
    source: Definitions,
    type: TypeId,
    position: uint32,
): boolean {
    design();
}
