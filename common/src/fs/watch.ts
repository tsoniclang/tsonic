import { Copyable } from "lang:capabilities";
import { drop } from "lang:classes";
import { Mutex } from "lang:threads";
import { close, type Endpoint } from "platform:io";
import { readyWhile } from "../executor/broker";
import { uncaught } from "../tasks";
import { type Watch as Source, watchOpen, watchNext } from "platform:fs/watch";
import { checkPath } from "./validate";

export type Observation = { kind: string, name: string };
type Poll = { port: Endpoint, event: Observation | null };

class Registration {
    private readonly active: Mutex<Shared<Source> | null>;

    constructor(source: owned<Source>) {
        this.active = new Mutex<Shared<Source> | null>(new Shared<Source>(move(source)));
    }

    closed(): boolean {
        using guard = this.active.lock();
        return guard.value === null;
    }

    private claim(): Shared<Source> | null {
        using guard = this.active.lock();
        if (guard.value === null) return null;
        return copy(guard.value);
    }

    poll(): Poll | null {
        const source = this.claim();
        if (source === null) return null;
        const event = watchNext(source.value);
        const port = source.value.port;
        if (event === null) return { port, event: null };
        return { port, event: { kind: event.kind, name: event.name } };
    }

    close(): void {
        let source: Shared<Source> | null = null;
        {
            using guard = this.active.lock();
            source = replace(guard.value, null);
        }
        if (source !== null) close(source.value.port);
    }

    @drop
    release(this: mut<Registration>): void {
        try { this.close(); } catch (error) { uncaught(move(error)); }
    }
}

export class Watch implements Copyable {
    private readonly registration: Shared<Registration>;
    private readonly persistent: boolean;

    constructor(path: string, name: string, recursive: boolean, persistent: boolean) {
        checkPath(path);
        const source = watchOpen(path, name, recursive);
        this.persistent = persistent;
        this.registration = new Shared<Registration>(new Registration(move(source)));
    }

    closed(): boolean { return this.registration.value.closed(); }
    close(): void { this.registration.value.close(); }

    async next(): Task<Observation | null> {
        const live = copy(this.registration);
        const persistent = this.persistent;
        while (true) {
            try {
                const result = live.value.poll();
                if (result === null || live.value.closed()) return null;
                const event = result.event;
                if (event !== null) return { kind: event.kind, name: event.name };
                await readyWhile(result.port, false, move((): boolean => persistent));
            } catch (error) {
                if (live.value.closed()) return null;
                throw move(error);
            }
        }
    }
}
