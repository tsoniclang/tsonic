import { startsWith } from "../text";
import { Mutex } from "../mutex";
import { replace } from "../ownership";
import { executor, slot } from "../threads";
import { type Endpoint, close } from "platform:io";

import { processNumber } from "platform:process";
import { adoptParent } from "platform:system/context";
import { parseInt32 } from "../numbers/integer";
import { variable, change } from "./context";

const parentKey = "TSONIC_PARENT_PID";
const channelKey = "TSONIC_PARENT_FD";

export function reserved(name: string): boolean {
    return name === parentKey || name === channelKey;
}

function declared(key: string, minimum: int32): int32 | null {
    const text = variable(key);
    if (text === null || text.startsWith("+") || text.startsWith("-")) {
        return null;
    }
    const number = parseInt32(text);
    return number !== null && number >= minimum ? number : null;
}

class Greeting {
    readonly id: int32;
    readonly channel: Mutex<Endpoint | null>;

    constructor(id: int32, channel: Endpoint | null) {
        this.id = id;
        this.channel = new Mutex<Endpoint | null>(channel);
    }
}

function receive(): Greeting {
    const parent = declared(parentKey, 1);
    const fd = declared(channelKey, 3);
    if (parent === null || fd === null || parent !== processNumber(true)) {
        return new Greeting(0, null);
    }
    const channel = adoptParent(parent, fd);
    if (channel === null) {
        return new Greeting(0, null);
    }
    try {
        change(parentKey, null);
        change(channelKey, null);
        return new Greeting(processNumber(false), channel);
    } catch (error) {
        close(channel);
        throw move(error);
    }
}

export function workerIdentity(): int32 {
    return slot<Greeting>(executor, receive).value.id;
}

export function takeWorkerChannel(): Endpoint | null {
    const greeting = slot<Greeting>(executor, receive);
    let guard = greeting.value.channel.lock();
    return replace(guard.value, null);
}
