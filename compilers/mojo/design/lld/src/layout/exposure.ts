/** [lld] Which parameters of its class a body depends on. A value that only moves or ends has the same text for every type. A read, a loan, a copy or a comparison has not. A call takes over the exposures of its callee until nothing changes. */
import type { ExpressionKind } from "@core/bodies/expressions";
import type { is } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import type { Suspension, Use } from "@program/targets/control/events";
import { design } from "../../design.js";
import { PairIndex } from "@base/identity/pair-index";
import type { InstanceId } from "@core/storage/key";
import { type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { TypeId } from "@types/rows/type-rows";
import { type Generics } from "./generic.js";
import type { Layout } from "./layout.js";

/** [lld] What a body needs to know about the parameters of its class, before its members are grouped. */
export class Exposures {
    constructor(program: Program, layout: Layout, generics: Generics, source: Definitions, uses: ValueUses) {
        design();
    }
    first(id: InstanceId): InstanceId {
        design();
    }

    chosen(first: InstanceId): boolean {
        design();
    }

    asked(first: InstanceId): boolean {
        design();
    }

    at(id: InstanceId, position: uint32): boolean {
        design();
    }

    refused(id: InstanceId): boolean {
        design();
    }

    /** [lld] Whether the body has the same text for every argument of its class. */
    none(program: Program, id: InstanceId): boolean {
        design();
    }
}

export function genericOwner(program: Program, body: uint32): TypeId | null {
    design();
}

export class ValueUses {
    // By body and expression: 1 if its value moves to a new owner, 2 if a copy of a whole
    // variable does, 3 for any other copy.
    given: PairIndex;
    // The operands whose text depends on the native type: 1 always, 2 unless the type is a text or a number.
    formed: PairIndex;

    constructor() {
        this.given = new PairIndex();
        this.formed = new PairIndex();
    }
}

export function instanceTarget(kind: ExpressionKind<Use, Invocation, Suspension>): InstanceId | null {
    design();
}
