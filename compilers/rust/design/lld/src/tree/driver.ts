/** [lld]
 * Owns: Closed calls and result duties of the selected executor.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import type { owned, ImplicitlyCopyable } from "@platform/core";
import type { ArrowForm, Type } from "./type.js";

export class DriverAction implements ImplicitlyCopyable {
    readonly path: string;
    readonly form: ArrowForm;
    readonly caller: boolean;
    constructor(path: owned<string>, form: ArrowForm, caller: boolean) {
        design();
    }
}

export class DriverCall implements ImplicitlyCopyable {
    readonly path: string;
    readonly caller: boolean;
    readonly fails: boolean;
    constructor(path: owned<string>, caller: boolean, fails: boolean) {
        design();
    }
}

export class DriverRight implements ImplicitlyCopyable {
    readonly field: string;
    readonly action: DriverAction;
    constructor(field: owned<string>, action: DriverAction) {
        design();
    }
}

export class FrameCall implements ImplicitlyCopyable {
    readonly call: DriverCall;
    readonly poll: DriverAction;
    readonly end: DriverAction;
    readonly stop: DriverRight;
    readonly wake: DriverRight;
    constructor(call: DriverCall, poll: DriverAction, end: DriverAction, stop: DriverRight, wake: DriverRight) {
        design();
    }
}

export class InstallCall implements ImplicitlyCopyable {
    readonly call: DriverCall;
    readonly register: Type;
    readonly detach: Type;
    readonly question: Type;
    readonly deliver: DriverAction;
    constructor(call: DriverCall, register: Type, detach: Type, question: Type, deliver: DriverAction) {
        design();
    }
}

export class DriverCalls implements ImplicitlyCopyable {
    readonly executor: string;
    readonly frame: FrameCall | null;
    readonly install: InstallCall | null;
    readonly stop: DriverAction;
    readonly report: DriverCall | null;
    constructor(
        executor: owned<string>,
        frame: FrameCall | null,
        install: InstallCall | null,
        stop: DriverAction,
        report: DriverCall | null,
    ) {
        design();
    }
}
