import type { Effects } from "../../../verify/effects/effects.js";
import type { Program } from "../../rows/program.js";
import type { Need, NeedId } from "./need.js";
import type { IdList } from "../../../base/identity/list.js";
import {
    Error,
    type borrow,
    type mut,
    type ImplicitlyCopyable,
    move,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { PassingMode, TypeRow } from "../../../types/rows/type-rows.js";

export const effectNever: uint32 = 0;
export const effectAlways: uint32 = 1;
export const effectDiffers: uint32 = 2;

export class Contract {
    readonly receiver: PassingMode | null;
    readonly inputs: List<PassingMode>;
    readonly lendsReceiver: boolean;
    readonly keepsReceiver: boolean;
    readonly fails: uint32;
    readonly waits: uint32;
    readonly executor: uint32;
    constructor(receiver: PassingMode | null, inputs: owned<List<PassingMode>>, loans: Loans, effects: MemberEffects) {
        this.receiver = receiver;
        this.inputs = move(inputs);
        this.lendsReceiver = loans.lends;
        this.keepsReceiver = loans.keeps;
        this.fails = effects.fails;
        this.waits = effects.waits;
        this.executor = effects.executor;
    }
}

export class Loans implements ImplicitlyCopyable {
    readonly lends: boolean;
    readonly keeps: boolean;
    constructor(lends: boolean, keeps: boolean) {
        this.lends = lends;
        this.keeps = keeps;
    }
}

export class MemberEffects implements ImplicitlyCopyable {
    readonly fails: uint32;
    readonly waits: uint32;
    readonly executor: uint32;
    constructor(fails: uint32, waits: uint32, executor: uint32) {
        this.fails = fails;
        this.waits = waits;
        this.executor = executor;
    }
}

export class CallRange implements ImplicitlyCopyable {
    readonly bodies: uint32;
    readonly expands: boolean;
    constructor(bodies: uint32, expands: boolean) {
        this.bodies = bodies;
        this.expands = expands;
    }
}

export class Range {
    readonly bounds: IdList<TypeRow>;
    readonly types: IdList<TypeRow>;
    readonly every: boolean;
    readonly uniform: boolean;
    readonly contract: Contract | null;
    readonly bodies: uint32;
    readonly expands: boolean;
    constructor(
        bounds: owned<IdList<TypeRow>>,
        types: owned<IdList<TypeRow>>,
        every: boolean,
        uniform: boolean,
        contract: owned<Contract | null>,
        call: CallRange,
    ) {
        this.bounds = move(bounds);
        this.types = move(types);
        this.every = every;
        this.uniform = uniform;
        this.contract = move(contract);
        this.bodies = call.bodies;
        this.expands = call.expands;
    }
}

export class Ranges {
    constructor(program: Program, effects: Effects) {
        throw new Error("Unfinished range checkpoint");
    }
    at(this: mut<Ranges>, program: Program, id: NeedId, need: Need, call: CallRange): borrow<Range, this> {
        throw new Error("Unfinished range checkpoint");
    }
}
