import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { type Endpoint, type Lease, acquire, descriptor, same } from "platform:io";
import { slot } from "platform:loop";
import { damaged } from "../host-failure";
import { suspend } from "../tasks";
import { WaitSet, open, change, sleep, wake as signal, close } from "./wait";

type Resume = (error: owned<Error | null>) => void;

// The queue may retain this right on another thread. A writer and
// retirement exclude one another, independently of the sleeping owner.
export class Wake implements Copyable {
    private readonly driver: Shared<Mutex<WaitSet | null>>;

    constructor(driver: Shared<Mutex<WaitSet | null>>) { this.driver = copy(driver); }

    signal(): void {
        using gate = this.driver.value.lock();
        if (gate.value !== null) signal(gate.value);
    }
}

class Ticket {
    readonly id: uint64;
    readonly port: Endpoint;
    readonly fd: int32;
    readonly writing: boolean;
    readonly resume: origins<Resume, resume>;
    generation: uint64;

    constructor(id: uint64, port: Endpoint, fd: int32, writing: boolean, resume: owned<Resume>) {
        this.id = id;
        this.port = port;
        this.fd = fd;
        this.writing = writing;
        this.resume = move(resume);
        this.generation = id;
    }
}

class Book {
    tickets: Ticket[];
    budget: uint32;
    ended: boolean;
    armed: boolean;
    idle: int64;
    private serial: uint64;

    constructor() {
        this.tickets = [];
        this.budget = 0;
        this.ended = false;
        this.armed = false;
        this.idle = 0;
        this.serial = 0;
    }

    allocate(this: mut<Book>): uint64 {
        if (this.ended) throw new Error("Executor ended");
        if (this.serial === 18446744073709551615) throw new Error("Wait tokens exhausted");
        this.serial += 1;
        return this.serial;
    }

    add(this: mut<Book>, set: WaitSet, ticket: owned<Ticket>): void {
        if (this.ended) throw new Error("Executor ended");
        if (this.tickets.count === 4294967295) throw new Error("Too many waits");
        this.tickets.reserve(this.tickets.count + 1);
        let other: uint64 = 0;
        for (const item of this.tickets) {
            if (item.fd === ticket.fd && item.writing !== ticket.writing) other = item.generation;
        }
        if (ticket.writing) change(set, ticket.fd, other, ticket.id);
        else change(set, ticket.fd, ticket.id, other);
        for (let i: uint32 = 0; i < this.tickets.count; i += 1) {
            if (this.tickets[i].fd === ticket.fd && this.tickets[i].writing === ticket.writing) {
                this.tickets[i].generation = ticket.id;
            }
        }
        this.tickets.add(move(ticket));
    }

    // Mark selected members with zero. Finish every change before taking
    // the first callback, so failure can still retire the entire book.
    take(this: mut<Book>, set: WaitSet, id: uint64, port: Endpoint | null, tokens: Slice<uint64>,
        batch: mut<Ticket[]>): void {
        if (this.tickets.count === 0) return;
        let reported = new Set<uint64>();
        for (const token of tokens) {
            if (token !== 0) reported.add(token);
        }
        let removed = new Set<uint64>();
        let changed = new Set<int32>();
        let count: uint32 = 0;
        for (let i: uint32 = 0; i < this.tickets.count; i += 1) {
            const generation = this.tickets[i].generation;
            if (this.tickets[i].id !== id && !reported.has(generation) &&
                (port === null || !same(this.tickets[i].port, port))) continue;
            removed.add(generation);
            changed.add(this.tickets[i].fd);
            this.tickets[i].generation = 0;
            count += 1;
        }
        batch.reserve(count);
        for (const fd of changed) {
            let input: uint64 = 0;
            let output: uint64 = 0;
            for (let i: uint32 = 0; i < this.tickets.count; i += 1) {
                if (this.tickets[i].fd !== fd) continue;
                const old = this.tickets[i].generation;
                if (old === 0) continue;
                const writing = this.tickets[i].writing;
                let current = writing ? output : input;
                if (current === 0) current = removed.has(old) ? this.allocate() : old;
                this.tickets[i].generation = current;
                if (writing) output = current;
                else input = current;
            }
            change(set, fd, input, output);
        }
        for (let i = this.tickets.count; i > 0; i -= 1) {
            if (this.tickets[i - 1].generation === 0) batch.add(this.tickets.remove(i - 1));
        }
        if (!this.armed && this.tickets.count === 0) this.budget = 0;
    }
}

class Broker {
    readonly driver: Shared<Mutex<WaitSet | null>>;
    readonly book: Mutex<Book>;

    constructor() {
        this.driver = new Shared<Mutex<WaitSet | null>>(new Mutex<WaitSet | null>(null));
        this.book = new Mutex<Book>(new Book());
    }

    set(): WaitSet {
        using gate = this.driver.value.lock();
        if (gate.value !== null) return copy(gate.value);
        const set = open();
        gate.value = copy(set);
        return move(set);
    }

    retire(keepPair: boolean): void {
        using gate = this.driver.value.lock();
        if (keepPair && gate.value !== null) {
            gate.value.discard();
            return;
        }
        const old = replace(gate.value, null);
        if (old !== null) close(old);
    }
}

function create(): Broker { return new Broker(); }

// Only the common executor arms the pair without endpoint interests.
export function arm(): Wake {
    const owner = slot<Broker>(create);
    using guard = owner.value.book.lock();
    if (guard.value.ended) throw new Error("Executor ended");
    owner.value.set().arm();
    guard.value.armed = true;
    return new Wake(owner.value.driver);
}

export function idle(): int64 {
    const owner = slot<Broker>(create);
    using guard = owner.value.book.lock();
    return guard.value.idle;
}

export function handle(): Wake {
    const owner = slot<Broker>(create);
    return new Wake(owner.value.driver);
}

export function wake(handle: Wake): void {
    try { handle.signal(); }
    catch { damaged("Executor wake failed. The owner may be asleep with work pending."); }
}

// A batch is in reverse insertion order. The first report keeps its
// host detail. The report has only one owner, so peers get fresh errors.
function deliver(batch: Ticket[], failure: owned<Error | null>): void {
    if (batch.count === 0) return;
    const message = failure === null ? null : failure.message;
    batch[batch.count - 1].resume(move(failure));
    for (let i = batch.count - 1; i > 0; i -= 1) {
        if (message === null) batch[i - 1].resume(null);
        else batch[i - 1].resume(new Error(message));
    }
}

function retire(broker: Broker, error: owned<Error | null>, ending: boolean): void {
    let pending: Ticket[] = [];
    let keepPair = false;
    {
        using guard = broker.book.lock();
        keepPair = guard.value.armed && error !== null;
        if (ending) guard.value.ended = true;
        guard.value.armed = keepPair;
        pending = replace(guard.value.tickets, []);
        guard.value.budget = 0;
    }
    try { broker.retire(keepPair); }
    catch (secondary) {
        // Shutdown alone has no earlier registration or driver failure.
        if (error === null) throw move(secondary);
    } finally {
        if (pending.count > 0) {
            const message = error === null ? "Executor ended" : error.message;
            if (error === null) pending[0].resume(new Error(message));
            else pending[0].resume(move(error));
            for (let i: uint32 = 1; i < pending.count; i += 1) pending[i].resume(new Error(message));
        }
    }
}

function reserve(broker: Broker): uint64 {
    try {
        using guard = broker.book.lock();
        return guard.value.allocate();
    } catch (error) {
        retire(broker, new Error(error.message), true);
        throw move(error);
    }
}

function register(broker: Broker, ticket: owned<Ticket>): void {
    let armed = false;
    try {
        using guard = broker.book.lock();
        armed = guard.value.armed;
        guard.value.add(broker.set(), move(ticket));
    } catch (error) {
        if (!armed) retire(broker, new Error(error.message), false);
        throw move(error);
    }
}

function withdraw(broker: Broker, id: uint64, port: Endpoint | null, batch: mut<Ticket[]>): void {
    try {
        using guard = broker.book.lock();
        if (guard.value.tickets.count === 0) return;
        const empty: uint64[] = [];
        guard.value.take(broker.set(), id, port, empty.slice(0), batch);
    } catch (error) {
        retire(broker, new Error(error.message), false);
        throw move(error);
    }
}

function detach(owner: Weak<Broker>, id: uint64, lease: Lease): void {
    const live = owner.upgrade();
    let retired: Ticket[] = [];
    if (live !== null) withdraw(live.value, id, null, retired);
}

function active(): boolean { return true; }

export function ready(port: Endpoint, writing: boolean): Task<void> {
    return readyWhile(port, writing, active);
}

export function readyWhile(port: Endpoint, writing: boolean, referenced: owned<() => boolean>): Task<void> {
    const owner = slot<Broker>(create);
    const weak = owner.weak();
    const lease = acquire(port);
    const fd = descriptor(lease);
    const id = reserve(owner.value);
    return suspend(
        move((resume: owned<Resume>): void => {
            register(owner.value, new Ticket(id, port, fd, writing, move(resume)));
        }),
        move((): void => { detach(weak, id, lease); }),
        move(referenced)
    );
}

export function cancel(port: Endpoint): void {
    const owner = slot<Broker>(create);
    let batch: Ticket[] = [];
    withdraw(owner.value, 0, port, batch);
    deliver(batch, new Error("Endpoint closed"));
}

function remaining(timeout: int32, depth: uint32, signals: uint32): uint32 {
    const limit: uint32 = 4294967295;
    if (timeout === 0 && signals === 0 && depth < 32) return 31;
    const turns = depth > limit - signals ? limit : depth + signals;
    return timeout === 0 && turns !== 0 ? turns - 1 : turns;
}

export function wait(timeout: int32, readyDepth: uint32): boolean {
    if (timeout < -1) throw new Error("Invalid wait timeout");
    const owner = slot<Broker>(create);
    let batch: Ticket[] = [];
    let armed = false;
    try {
        {
            using guard = owner.value.book.lock();
            armed = guard.value.armed;
            if (!armed && guard.value.tickets.count === 0) return false;
            if (timeout === 0 && guard.value.budget !== 0) {
                guard.value.budget -= 1;
                return false;
            }
        }
        const set = owner.value.set();
        const tokens = sleep(set, timeout);
        using guard = owner.value.book.lock();
        if (armed && timeout !== 0) {
            const delta = set.elapsed();
            if (delta > 0) {
                const limit: int64 = 9223372036854775807;
                guard.value.idle = delta > limit - guard.value.idle ? limit : guard.value.idle + delta;
            }
        }
        guard.value.take(set, 0, null, tokens.slice(0), batch);
        if (armed || guard.value.tickets.count !== 0) {
            guard.value.budget = remaining(timeout, readyDepth, batch.count);
        }
    } catch (error) {
        if (armed) {
            retire(owner.value, new Error(error.message), false);
            throw move(error);
        }
        retire(owner.value, move(error), false);
        return true;
    }
    deliver(batch, null);
    return true;
}

export function shutdown(): void {
    const owner = slot<Broker>(create);
    retire(owner.value, null, true);
}
