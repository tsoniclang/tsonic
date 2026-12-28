import { close, ready, reference, type Endpoint } from "platform:io";
import { uncaught } from "../tasks";
import { watchOpen, watchNext } from "platform:fs/watch";
import { checkPath } from "./validate";

export type Observation = { kind: string, name: string };

class Registration {
    readonly token: Endpoint;
    readonly retired: Atomic<boolean>;

    constructor(token: Endpoint) {
        this.token = token;
        this.retired = new Atomic<boolean>(false);
    }

    close(): void {
        if (!this.retired.compareExchange(false, true)) close(this.token);
    }

    @drop
    release(this: mut<Registration>): void {
        try { this.close(); } catch (error) { uncaught(error); }
    }
}

export class Watch implements Copyable {
    private readonly registration: Shared<Registration>;

    constructor(path: string, name: string, recursive: boolean, persistent: boolean) {
        checkPath(path);
        const token = watchOpen(path, name, recursive);
        reference(token, persistent);
        this.registration = new Shared<Registration>(new Registration(token));
    }

    closed(): boolean { return this.registration.value.retired.load(); }
    close(): void { this.registration.value.close(); }

    async next(): Task<Observation | null> {
        const live = copy(this.registration);
        while (!live.value.retired.load()) {
            const event = watchNext(live.value.token);
            if (event !== null) return { kind: event.kind, name: event.name };
            try { await ready(live.value.token, false); }
            catch (error) {
                if (!live.value.retired.load()) throw move(error);
            }
        }
        return null;
    }
}
