import { Mutex } from "../mutex";
import { Rc } from "../rc";
import { next, end, find, slice, start } from "../text";
import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";

import { uncaught } from "../tasks";
import { type Plan, type Launch, startChild as launch } from "../child_process/system";
import type { Endpoint } from "platform:io";
import { Child } from "./child";
import { ChildIO } from "./operations";
import { systemErrors } from "./tables";
import { hostFailure } from "../host-failure";
import { collectSync as pump } from "./pump";
import { invalid, validateEnvironment } from "./arguments";
import { reserved } from "./greeting";
import { snapshot } from "./context";

export type NativePlan = Plan;

export function prepare(file: string, args: Slice<string>, cwd: string | null): NativePlan {
    const issue = invalid(file, args, cwd);
    if (issue !== null) {
        throw new Error("ERR_INVALID_ARG_VALUE: " + issue);
    }
    let values: string[] = [];
    values.reserve(args.len());
    for (const arg of args) {
        values.push(arg);
    }
    return {
        file,
        args: move(values),
        cwd,
        path: "/bin:/usr/bin",
        environment: null,
        stdin: "pipe",
        stdout: "pipe",
        stderr: "pipe",
        detached: false,
        channel: null,
    };
}

export function configure(
    plan: mut<NativePlan>,
    input: string,
    output: string,
    error: string,
    detached: boolean,
): void {
    plan.stdin = input;
    plan.stdout = output;
    plan.stderr = error;
    plan.detached = detached;
}

export function useEnvironment(plan: mut<NativePlan>, entries: owned<string[]>): void {
    validateEnvironment(entries);
    let values: string[] = [];
    values.reserve(entries.len());
    for (const entry of entries) {
        const equal = entry.find("=");
        if (equal === null) {
            throw new Error("Invalid environment entry");
        }
        const name = entry.slice(entry.start(), equal);
        if (reserved(name)) {
            continue;
        }
        values.push(entry);
        if (name === "PATH") {
            plan.path = entry.slice(entry.next(equal) ?? entry.end());
        }
    }
    plan.environment = move(values);
}

export function inheritChannel(plan: mut<NativePlan>, endpoint: Endpoint): void {
    if (plan.channel !== null) {
        throw new Error("Worker channel already supplied");
    }
    plan.channel = endpoint;
}

class Running {
    readonly io: ChildIO;
    readonly state: Mutex<Child>;

    constructor(io: owned<ChildIO>, failure: string | null, limit: uint32, signal: int32) {
        this.state = new Mutex<Child>(new Child(limit, signal, io.channels(), failure));
        this.io = move(io);
    }

    @drop
    release(this: mut<Running>): void {
        try {
            let guard = this.state.lock();
            try {
                guard.value.release(this.io);
            } finally {
                if (guard.value.running()) {
                    this.io.close(3);
                }
            }
        } catch (error) {
            uncaught(move(error));
        }
    }
}

function startupProblem(error: Error): string | null {
    const detail = hostFailure(error);
    if (detail === null) {
        return null;
    }
    const code = detail.nativeCode;
    if (is<string>(code)) {
        return code;
    }
    if (code !== null) {
        for (const entry of systemErrors()) {
            if (entry.value === code) {
                return entry.key;
            }
        }
    }
    return error.message;
}

export class NativeChild implements Clone {
    readonly owner: Rc<Running>;

    constructor(plan: owned<NativePlan>, limit: uint32, signal: int32) {
        let result: Launch | null = null;
        let failure: string | null = null;
        try {
            result = launch(move(plan));
        } catch (error) {
            failure = startupProblem(error);
            if (failure === null) {
                throw move(error);
            }
        }
        const io = new ChildIO(move(result));
        this.owner = new Rc<Running>(new Running(move(io), failure, limit, signal));
    }
}

export function startChild(plan: owned<NativePlan>, limit: uint32, signal: int32): NativeChild {
    if (plan.environment === null) {
        useEnvironment(plan, snapshot(false));
    }
    return new NativeChild(move(plan), limit, signal);
}

export function processId(child: NativeChild): int32 | null {
    return child.owner.value.io.pid();
}

export function status(child: NativeChild): int32 | null {
    let guard = child.owner.value.state.lock();
    return guard.value.status();
}

export function problem(child: NativeChild): string | null {
    let guard = child.owner.value.state.lock();
    return guard.value.problem();
}

export function killed(child: NativeChild): boolean {
    let guard = child.owner.value.state.lock();
    return guard.value.killed();
}

export function takePipe(child: NativeChild, index: int32): Endpoint | null {
    let guard = child.owner.value.state.lock();
    if (!guard.value.takePipe(index)) {
        return null;
    }
    return child.owner.value.io.endpoint(index);
}

export function sendSignal(child: NativeChild, number: int32): boolean {
    let guard = child.owner.value.state.lock();
    return guard.value.sendSignal(child.owner.value.io, number);
}

export function expired(child: NativeChild): void {
    let guard = child.owner.value.state.lock();
    guard.value.expired(child.owner.value.io);
}

export function referenceChild(child: NativeChild, enabled: boolean): void {
    let guard = child.owner.value.state.lock();
    if (guard.value.running()) {
        child.owner.value.io.reference(enabled);
    }
}

export function childReady(child: NativeChild): Task<void> {
    return child.owner.value.io.ready(3);
}

export function waitStatus(child: NativeChild): void {
    let guard = child.owner.value.state.lock();
    guard.value.waitStatus(child.owner.value.io);
}

export function closeInput(child: NativeChild): void {
    let guard = child.owner.value.state.lock();
    guard.value.closeInput(child.owner.value.io);
}

export function readOutput(child: NativeChild, index: int32): boolean {
    let guard = child.owner.value.state.lock();
    return guard.value.readOutput(child.owner.value.io, index);
}

function holds(child: NativeChild, index: int32): boolean {
    let guard = child.owner.value.state.lock();
    return guard.value.owns(index);
}

export async function outputReady(child: NativeChild, index: int32): Task<void> {
    if (!holds(child, index)) {
        return;
    }
    const pending = child.clone();
    try {
        await pending.owner.value.io.ready(index);
    } catch (error) {
        if (holds(pending, index)) {
            throw move(error);
        }
    }
}

export function collect(child: NativeChild, index: int32): uint8[] {
    let guard = child.owner.value.state.lock();
    return guard.value.collect(index);
}

export function collectSync(child: NativeChild, input: Slice<uint8>, timeout: uint32): void {
    let guard = child.owner.value.state.lock();
    pump(guard.value, child.owner.value.io, input, timeout);
}
