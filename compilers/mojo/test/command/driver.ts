// A private provider for command tests. It accepts exactly one immediate turn.
import { Clone, Copy } from "lang:capabilities";
export class Endpoint implements Copy {}
export class Signal implements Clone {
    constructor() {}
}
export class Port implements Clone {
    constructor() {}
}

async function turn(): Task<void> {}
export function interested(endpoint: Endpoint, writing: boolean, referenced: owned<() => boolean>): Task<void> {
    return turn();
}
export function handle(): Signal {
    return new Signal();
}
export function signal(token: Signal): void {}
export function poll(ms: int32, depth: uint32): boolean {
    return false;
}
export function forget(endpoint: Endpoint): void {}
export function close(): void {}

export function submit(
    resume: owned<() => boolean>,
    end: owned<() => void>,
    main: boolean,
    independent: boolean,
): uint64 {
    if (!main || independent) {
        throw new Error("wrong entry flags");
    }
    try {
        if (!resume()) {
            throw new Error("unexpected pending entry");
        }
    } finally {
        end();
    }
    return 1;
}
export function halt(ticket: uint64): void {}
export function inbox(): Port {
    return new Port();
}
export function publish(port: Port, ticket: uint64): void {}
export function elapsed(): int64 {
    return 73;
}
export function drain(): int32 {
    return 0;
}

type Delivered = (error: owned<Error | null>) => void;
type Registration = (resume: owned<Delivered>) => void;
type Live = () => boolean;
export function running(): uint64 {
    return 1;
}
export function worker(): void {
    throw new Error("unexpected worker claim");
}
export function listen(
    register: owned<Registration>,
    detach: owned<() => void>,
    referenced: owned<Live | null>,
    deliver: owned<Delivered>,
): uint64 {
    register(move((error: owned<Error | null>): void => {}));
    detach();
    deliver(null);
    return 2;
}
export function retire(ticket: uint64): void {}
export function enqueue(action: owned<() => void>): void {
    action();
}
export function report(error: owned<Error>): void {
    throw move(error);
}
