/** [lld]
 * Data and work: The contract of an external operation, with its conditions and reasons for refusal in
 *   `OperationSupport`, and the device facts of an external class in `DeviceClass`
 * Keep an explicit requires fact distinct from the residual text. An explicit
 * "nothing" is stated without a residual. Preserve both on application.
 * Compare the whole executor contract of an input. In particular a local end with no executor differs from a live owner and from synchronous receiver entry.
 * Excludes: Author identity
 */

import { design } from "../design.js";
import { type Condition } from "./conditions.js";
import type { Id } from "../base/identity/id.js";
import { type borrow, type ImplicitlyCopyable, type owned, type uint32 } from "../platform/core.js";
import { type List } from "../platform/list.js";

export { type BoundedInput, boundFresh, boundReceiver } from "./facts.js";
import type { Item } from "./items.js";
import {
    type CallbackExecutor,
    type BoundedInput,
    type AllowedValue,
    type Write,
    Writes,
    type RuntimeRole,
} from "./facts.js";

export function systemContract(item: Item): boolean {
    design();
}

export class Passing implements ImplicitlyCopyable {
    readonly executor: CallbackExecutor | null;
    readonly retained: boolean;
    readonly plain: boolean;

    readonly byteCount: uint32 | null;

    readonly bound: BoundedInput | null;

    constructor(
        retained: boolean,
        plain: boolean,
        byteCount: uint32 | null,
        bound: BoundedInput | null,
        executor: CallbackExecutor | null,
    ) {
        design();
    }
}

export class CallTiming implements ImplicitlyCopyable {
    readonly later: boolean;
    readonly overlapping: boolean;

    constructor(later: boolean, overlapping: boolean) {
        design();
    }
}

export class CallRule implements ImplicitlyCopyable {
    readonly stated: boolean;
    readonly later: boolean;
    readonly overlapping: boolean;
    readonly refusal: string | null;

    readonly kernel: boolean;
    readonly foreign: boolean;

    constructor(stated: boolean, timing: CallTiming, refusal: owned<string | null>, kernel: boolean, foreign: boolean) {
        design();
    }
}

export class ParameterRule {
    readonly executor: CallbackExecutor | null;
    readonly bound: BoundedInput | null;
    readonly byteCount: uint32 | null;
    readonly normal: Write;
    readonly failure: Write;
    readonly retained: boolean;
    readonly plain: boolean;
    readonly condition: Condition;
    readonly calls: CallRule;

    sameExecutor(other: ParameterRule): boolean {
        design();
    }

    constructor(
        writes: Writes,
        passing: Passing,
        condition: Condition,
        calls: CallRule,
        values: owned<List<AllowedValue> | null>,
    ) {
        design();
    }

    excludesMinimum(): boolean {
        design();
    }
    limited(): boolean {
        design();
    }
    valueCount(): uint32 {
        design();
    }

    value(slot: uint32): AllowedValue | null {
        design();
    }

    copied(): ParameterRule {
        design();
    }
}

export class DeviceClass implements ImplicitlyCopyable {
    readonly encoded: boolean;
    readonly feature: string | null;

    constructor(encoded: boolean, feature: owned<string | null>) {
        design();
    }
}

export class DeviceOperation implements ImplicitlyCopyable {
    readonly role: string | null;
    readonly feature: string | null;
    readonly place: boolean;
    readonly implemented: boolean;

    constructor(role: owned<string | null>, feature: owned<string | null>, place: boolean, implemented: boolean) {
        design();
    }
}

export class ForeignLink implements ImplicitlyCopyable {
    readonly symbol: string;
    readonly archive: string;

    constructor(symbol: owned<string>, archive: owned<string>) {
        design();
    }
}

export class OperationSupport implements ImplicitlyCopyable {
    readonly statedRequires: boolean;
    readonly condition: string | null;
    readonly unsupported: string | null;

    readonly foreign: ForeignLink | null;
    readonly fixed: boolean;

    constructor(
        statedRequires: boolean,
        condition: owned<string | null>,
        unsupported: owned<string | null>,
        foreign: ForeignLink | null,
        fixed: boolean,
    ) {
        design();
    }
}

export class Failures implements ImplicitlyCopyable {
    readonly entry: boolean;
    readonly execution: boolean | null;
    readonly close: boolean | null;

    constructor(entry: boolean, execution: boolean | null, close: boolean | null) {
        design();
    }
}

export class OperationPlatform implements ImplicitlyCopyable {
    readonly device: DeviceOperation | null;
    readonly runtime: RuntimeRole | null;
    readonly noResultCalls: boolean;
    readonly needsExecutor: boolean;
    readonly reenters: boolean;

    constructor(
        device: DeviceOperation | null,
        runtime: RuntimeRole | null,
        noResultCalls: boolean,
        needsExecutor: boolean,
        reenters: boolean,
    ) {
        design();
    }
}

export class OperationRule implements ImplicitlyCopyable {
    readonly mayFail: boolean;
    readonly executionMayFail: boolean;
    readonly closeMayFail: boolean;
    readonly statedWork: boolean;
    readonly ends: boolean | null;
    readonly independent: boolean;
    readonly statedRequires: boolean;
    readonly condition: string | null;
    readonly unsupported: string | null;

    readonly device: DeviceOperation | null;
    readonly runtime: RuntimeRole | null;
    readonly foreign: ForeignLink | null;
    readonly fixed: boolean;
    readonly noResultCalls: boolean;
    readonly needsExecutor: boolean;
    /** [lld] It can call the program before it returns. Unstated counts as true. The end of a value of the program is such a call, so an operation that states false ends none of its inputs before it returns. */
    readonly reenters: boolean;

    constructor(
        failures: Failures,
        ends: boolean | null,
        independent: boolean,
        support: OperationSupport,
        platform: OperationPlatform,
    ) {
        design();
    }

    applied(ends: boolean | null, reason: string | null, work: boolean): OperationRule {
        design();
    }
}

export class PlaceRule implements ImplicitlyCopyable {
    readonly number: uint32;
    readonly calls: CallRule;

    constructor(number: uint32, calls: CallRule) {
        design();
    }
}

export class InputRules {
    readonly parameters: List<ParameterRule>;

    constructor(parameters: owned<List<ParameterRule>>, places: owned<List<PlaceRule>>) {
        design();
    }

    placeCount(): uint32 {
        design();
    }
    placeAt(index: uint32): borrow<PlaceRule, this> {
        design();
    }

    place(number: uint32): CallRule {
        design();
    }

    copied(): InputRules {
        design();
    }
}

export type RulesId = Id<ExternalRules>;

export class ExternalRules {
    readonly id: string;
    readonly described: boolean;
    readonly effects: OperationRule;
    readonly unsafe: boolean;
    readonly receiver: ParameterRule | null;
    readonly inputs: InputRules;

    constructor(
        id: owned<string>,
        described: boolean,
        effects: OperationRule,
        receiver: owned<ParameterRule | null>,
        inputs: owned<InputRules>,
    ) {
        design();
    }

    copied(): ExternalRules {
        design();
    }

    applied(effects: OperationRule): ExternalRules {
        design();
    }

    linked(id: string): ExternalRules {
        design();
    }

    parameterCount(): uint32 {
        design();
    }

    input(position: owned<uint32>): borrow<ParameterRule> {
        design();
    }

    parameter(slot: owned<uint32>): borrow<ParameterRule> {
        design();
    }

    limited(): boolean {
        design();
    }
}
