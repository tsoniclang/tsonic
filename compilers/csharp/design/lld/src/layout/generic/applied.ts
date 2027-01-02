import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import { Id } from "@base/identity/id";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Selection } from "@program/targets/publication/select";
import { type TypeId } from "@types/rows/type-rows";
import { type BoundArgument, type OpenCall } from "./contracts.js";

export class AppliedAnswer {
    readonly form: uint32;
    readonly member: uint32;
    readonly method: Id<InstanceKey>;
    readonly given: BoundArgument[] | null;

    constructor(form: uint32, member: uint32, method: Id<InstanceKey>, given: owned<BoundArgument[] | null>) {
        design();
    }
}

/** [lld] The generic classes with one policy for all their applications. A class is refused if one of its answers has a closed body or gives a composed type for a parameter of the interface. Refusing one can close more bodies, so the caller repeats until nothing is new. */
export class AppliedPolicies {
    answers: AppliedAnswer[];

    constructor() {
        design();
    }

    add(
        this: mut<AppliedPolicies>,
        program: Program,
        selected: Selection,
        source: Definitions,
        site: AnswerSite,
        call: OpenCall | null,
    ): void {
        design();
    }

    has(form: uint32): boolean {
        design();
    }

    open(program: Program, type: TypeId): boolean {
        design();
    }

    refuse(this: mut<AppliedPolicies>, closed: Uint32Vector): boolean {
        design();
    }

    answer(form: uint32, member: uint32): borrow<AppliedAnswer, this> {
        design();
    }
}

export class AnswerSite implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly member: uint32;
    readonly method: Id<InstanceKey>;

    constructor(type: TypeId, member: uint32, method: Id<InstanceKey>) {
        design();
    }
}
