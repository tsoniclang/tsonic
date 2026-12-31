import { Mutex } from "../mutex";
import { current, slot } from "../threads/slot";
import { executor } from "platform:loop";
import { finishProgram } from "platform:process";
import type { Owner } from "../events/registry";
import { pid } from "./id";
import { releaseSignal } from "./signals";
import { writeStandard } from "./output";

class Status {
    code: int32 | null;
    ending: boolean;

    constructor() {
        this.code = null;
        this.ending = false;
    }
}

class ExitState {
    readonly status: Mutex<Status>;
    constructor() {
        this.status = new Mutex<Status>(new Status());
    }
}

function create(): ExitState {
    return new ExitState();
}

export function programStatus(): int32 | null {
    const state = current<ExitState>(executor);
    if (state === null) {
        return null;
    }
    let guard = state.value.status.lock();
    return guard.value.code;
}

export function setProgramStatus(code: int32 | null): void {
    const state = slot<ExitState>(executor, create);
    let guard = state.value.status.lock();
    guard.value.code = code;
}

function warning(text: string): void {
    writeStandard(2, text);
}

export function notifyEnding(owner: Owner | null, before: boolean, code: int32): int32 {
    if (owner === null) {
        return programStatus() ?? code;
    }
    if (!before) {
        const state = slot<ExitState>(executor, create);
        let guard = state.value.status.lock();
        if (guard.value.ending) {
            return guard.value.code ?? code;
        }
        guard.value.ending = true;
    }
    owner.ending(before, programStatus() ?? code, pid(), warning, releaseSignal);
    return programStatus() ?? code;
}

export function endProgram(owner: Owner, code: int32): never {
    setProgramStatus(code);
    finishProgram(notifyEnding(owner, false, code));
}
