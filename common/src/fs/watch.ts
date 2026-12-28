import { NativeWatch, watchOpen, watchNext, watchClose } from "platform:fs/watch";
import { checkPath } from "./validate";

export type Observation = { kind: string, name: string };

class Registration {
    readonly token: NativeWatch;
    readonly retired: Atomic<boolean>;

    constructor(token: NativeWatch) {
        this.token = token;
        this.retired = new Atomic<boolean>(false);
    }

    close(): void {
        if (this.retired.load()) return;
        this.retired.store(true);
        watchClose(this.token);
    }

    @drop
    release(this: mut<Registration>): void {
        try { this.close(); } catch { }
    }
}

export class Watch implements Copyable {
    private readonly registration: Shared<Registration>;

    constructor(path: string, name: string, recursive: boolean, persistent: boolean) {
        checkPath(path);
        const token = watchOpen(path, name, recursive, persistent);
        this.registration = new Shared<Registration>(new Registration(token));
    }

    closed(): boolean { return this.registration.value.retired.load(); }
    close(): void { this.registration.value.close(); }

    async next(): Task<Observation | null> {
        const live = copy(this.registration);
        if (live.value.retired.load()) return null;
        const event = await watchNext(live.value.token);
        if (live.value.retired.load()) return null;
        if (event === null) {
            live.value.close();
            return null;
        }
        return { kind: event.kind, name: event.name };
    }
}
