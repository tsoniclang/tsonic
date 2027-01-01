/** [lld] What a generic class or function asks of its parameters, and where a method names a condition. */
import type { Definitions } from "@program/targets/definitions";
import { design } from "../../design.js";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceId } from "@core/storage/key";
import { type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { type TypeId } from "@types/rows/type-rows";
import type { Families } from "./definitions.js";
import { type Generics } from "./generic.js";
import type { Layout } from "./layout.js";

/** [lld] What Mojo may do with a value of this type: 0 only move it, 1 also end it, 3 also copy it without a word. */
export function powers(program: Program, layout: Layout, type: TypeId): uint32 {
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

    /** [lld] The bodies follow the classes, and both follow the groups. */
    settle(this: mut<Bounds>, program: Program, layout: Layout, families: Families): void {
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
