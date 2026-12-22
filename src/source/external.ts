import { move, type owned, type uint32 } from "../platform/core.js";
import { rowAt, rowCount, type List } from "../platform/list.js";
import type { OperationEffects } from "./provider-effects.js";
import type { ParameterRule } from "./parameter.js";

export class ExternalRules {
    readonly revision: string;
    readonly start: uint32;
    private readonly parameters: List<ParameterRule>;
    readonly effects: OperationEffects;

    constructor(revision: string, start: uint32, parameters: owned<List<ParameterRule>>, effects: OperationEffects) {
        this.revision = revision;
        this.start = start;
        this.parameters = move(parameters);
        this.effects = effects;
    }

    parameterCount(): uint32 { return rowCount(this.parameters); }
    parameter(slot: uint32): ParameterRule { return rowAt(this.parameters, slot); }
}
