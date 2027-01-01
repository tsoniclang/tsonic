/** [lld] The native definitions of generic classes, records, unions and routines. A class has one struct. Records, unions and optional values are structural and keep a comparison of their payloads. A routine stands in the struct if its text is the same for all applications, otherwise beside it. */
import { design } from "../../design.js";
import { Contracts } from "./contracts.js";
import type { Intrinsic } from "../tree/intrinsic.js";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceId } from "@core/storage/key";
import { type origins, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Definitions, type Representatives } from "@program/targets/definitions";
import { type TypeId } from "@types/rows/type-rows";
import { Generics } from "./generic.js";
import type { Layout } from "./layout.js";

export class Families {
    readonly contracts: Contracts;
    readonly source: origins<Definitions, program | layout>;
    readonly groups: Representatives;
    readonly generics: Generics;

    constructor(
        program: Program,
        layout: Layout,
        defined: Uint32Vector,
        visible: Uint32Vector,
        witnesses: Uint32Vector,
        given: PairIndex,
    ) {
        design();
    }

    first(body: uint32): uint32 {
        design();
    }

    next(body: uint32): uint32 | null {
        design();
    }

    shapeCount(type: TypeId): uint32 {
        design();
    }

    shapeName(program: Program, type: TypeId, position: uint32): string | null {
        design();
    }

    shapeArgument(type: TypeId, image: TypeId, position: uint32): TypeId {
        design();
    }

    shapeVariable(owner: TypeId, source: TypeId): uint32 | null {
        design();
    }

    variable(owner: TypeId | null, routine: InstanceId | null, position: uint32): uint32 | null {
        design();
    }

    arm(union: TypeId, member: TypeId): TypeId {
        design();
    }

    tag(program: Program, union: TypeId, member: TypeId): uint32 {
        design();
    }

    /** [lld] The parameters of the struct that its objects own. They decide whether it has a copy, and whether Mojo can end it. */
    held(program: Program, type: TypeId): Uint32Vector {
        design();
    }

    copyable(program: Program, layout: Layout, type: TypeId): boolean {
        design();
    }

    /** [lld] Whether an application of the struct has an end that the program plans. */
    ends(type: TypeId): boolean {
        design();
    }

    /** [lld] Whether the body stands in the one struct of its class, with the parameters of that struct. */
    member(id: InstanceId): boolean {
        design();
    }

    /** [lld] What Mojo may do with a value of this parameter of the struct: 0 only move it, 1 also end it, 3 also copy it. */
    floor(program: Program, layout: Layout, type: TypeId, position: uint32): uint32 {
        design();
    }

    extraFloor(program: Program, layout: Layout, type: TypeId, number: uint32): uint32 {
        design();
    }

    /** [lld] The same for a parameter of its class in the body of a routine, for all applications that the body stands for. */
    power(program: Program, layout: Layout, id: InstanceId, position: uint32): uint32 {
        design();
    }

    /** [lld] Whether a value of this declared type only moves in the body of a routine, though its type here is a number. */
    passes(program: Program, layout: Layout, id: InstanceId, declared: TypeId): boolean {
        design();
    }

    /** [lld] Whether the body depends on the native form of this argument of its class. */
    exposed(program: Program, id: InstanceId, position: uint32): boolean {
        design();
    }

    constraint(program: Program, layout: Layout, type: TypeId): Intrinsic {
        design();
    }

    routine(id: InstanceId): boolean {
        design();
    }

    applied(type: TypeId): boolean {
        design();
    }
}
