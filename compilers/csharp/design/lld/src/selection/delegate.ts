import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { ParameterRule, InputRules } from "@source/external";
import type { TypeId, PassingMode } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { DelegateCall, Transport } from "../tree/binding.js";

export function delegateName(program: Program, id: TypeId): string | null {
    design();
}

export function hostInput(program: Program, id: TypeId, mode: PassingMode): Transport | null {
    design();
}

export function callback(
    program: Program,
    layout: mut<Layout>,
    id: TypeId,
    mode: PassingMode,
    rules: ParameterRule,
): Transport | null {
    design();
}

export class Results {
    active: Set<uint32>;
    position: uint32;
    calls: DelegateCall[];

    constructor() {
        design();
    }

    result(this: mut<Results>, program: Program, id: TypeId, rules: InputRules): Transport | null {
        design();
    }
}

export function delegateResult(
    program: Program,
    layout: mut<Layout>,
    id: TypeId,
    rules: InputRules,
    search: mut<Results>,
): Transport | null {
    design();
}
