import type { owned, ImplicitlyCopyable } from "@platform/core";
import type { ArrowForm, Type } from "./type.js";

// The name, call and end conventions belong to the selected closed arrow.
export class DriverAction implements ImplicitlyCopyable {
    readonly path: string;
    readonly form: ArrowForm;
    readonly caller: boolean;
    constructor(path: owned<string>, form: ArrowForm, caller: boolean) {
        this.path = path;
        this.form = form;
        this.caller = caller;
    }
}

export class DriverCall implements ImplicitlyCopyable {
    readonly path: string;
    readonly caller: boolean;
    readonly fails: boolean;
    constructor(path: owned<string>, caller: boolean, fails: boolean) {
        this.path = path;
        this.caller = caller;
        this.fails = fails;
    }
}

export class DriverRight implements ImplicitlyCopyable {
    readonly field: string;
    readonly action: DriverAction;
    constructor(field: owned<string>, action: DriverAction) {
        this.field = field;
        this.action = action;
    }
}

export class FrameCall implements ImplicitlyCopyable {
    readonly call: DriverCall;
    readonly poll: DriverAction;
    readonly end: DriverAction;
    readonly stop: DriverRight;
    readonly wake: DriverRight;
    constructor(call: DriverCall, poll: DriverAction, end: DriverAction, stop: DriverRight, wake: DriverRight) {
        this.call = call;
        this.poll = poll;
        this.end = end;
        this.stop = stop;
        this.wake = wake;
    }
}

export class InstallCall implements ImplicitlyCopyable {
    readonly call: DriverCall;
    readonly register: Type;
    readonly detach: Type;
    readonly question: Type;
    readonly deliver: DriverAction;
    constructor(call: DriverCall, register: Type, detach: Type, question: Type, deliver: DriverAction) {
        this.call = call;
        this.register = register;
        this.detach = detach;
        this.question = question;
        this.deliver = deliver;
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
        this.report = report;
        this.executor = executor;
        this.frame = frame;
        this.install = install;
        this.stop = stop;
    }
}
