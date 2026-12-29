import { Arc } from "../arc";
import { Weak } from "../rc";
import { replace } from "../ownership";
import { Map, Set } from "../collections";
import { operators } from "lang:arithmetic";
import { Clone } from "lang:capabilities";
import { Mutex, type MutexGuard } from "../mutex";
import { type Endpoint, type Lease, acquire, descriptor, same } from "platform:io";
import { slot, executor } from "../threads";
import { damaged } from "../host-failure";
import { suspend } from "../tasks";
import { WaitSet } from "./wait";
import { PostQueue } from "./posts";

type Resume = (error: owned<Error | null>) => void;

// The queue may retain this right on another thread. A writer and
// retirement exclude one another, independently of the sleeping owner.
export class Wake implements Clone {
    private readonly driver: Arc<Mutex<WaitSet | null>>;

    [operators.clone](this: Wake): Wake {
        return new Wake(this.driver);
    }

    constructor(driver: Arc<Mutex<WaitSet | null>>) {
        this.driver = driver.clone();
    }

    signal(): void {
        ring(this.driver);
    }
}

function ring(driver: Arc<Mutex<WaitSet | null>>): void {
    try {
        let gate = driver.value.lock();
        const current: borrow<WaitSet | null> = gate.value;
        if (current !== null) {
            current.wake();
        }
    } catch {
        damaged("Executor wake failed. The owner may be asleep with work pending.");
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
    notifications: Map<uint64, Resume>;
    budget: uint32;
    ended: boolean;
    armed: boolean;
    idle: int64;
    private serial: uint64;

    constructor() {
        this.tickets = [];
        this.notifications = new Map<uint64, Resume>();
        this.budget = 0;
        this.ended = false;
        this.armed = false;
        this.idle = 0;
        this.serial = 0;
    }

    listening(): boolean {
        return this.armed || this.tickets.len() !== 0 || this.notifications.len() !== 0;
    }

    allocate(this: mut<Book>): uint64 {
        if (this.ended) {
            throw new Error("Executor ended");
        }
        if (this.serial === 18446744073709551615) {
            throw new Error("Wait tokens exhausted");
        }
        this.serial += 1;
        return this.serial;
    }

    add(this: mut<Book>, set: WaitSet, ticket: owned<Ticket>): void {
        if (this.ended) {
            throw new Error("Executor ended");
        }
        if (this.tickets.len() === 4294967295) {
            throw new Error("Too many waits");
        }
        this.tickets.reserve(1);
        let other: uint64 = 0;
        for (const item of this.tickets) {
            if (item.fd === ticket.fd && item.writing !== ticket.writing) {
                other = item.generation;
            }
        }
        if (ticket.writing) {
            set.change(ticket.fd, other, ticket.id);
        } else {
            set.change(ticket.fd, ticket.id, other);
        }
        for (let i: uint32 = 0; i < this.tickets.len(); i += 1) {
            if (this.tickets[i].fd === ticket.fd && this.tickets[i].writing === ticket.writing) {
                this.tickets[i].generation = ticket.id;
            }
        }
        this.tickets.push(move(ticket));
    }

    // Mark selected members with zero. Finish every change before taking
    // the first callback, so failure can still retire the entire book.
    mark(this: mut<Book>, set: WaitSet, id: uint64, port: Endpoint | null, tokens: Slice<uint64>): uint32 {
        if (this.tickets.len() === 0) {
            return 0;
        }
        let reported = new Set<uint64>();
        for (const token of tokens) {
            if (token !== 0) {
                reported.insert(token);
            }
        }
        let removed = new Set<uint64>();
        let changed = new Set<int32>();
        let count: uint32 = 0;
        for (let i: uint32 = 0; i < this.tickets.len(); i += 1) {
            const generation = this.tickets[i].generation;
            if (
                this.tickets[i].id !== id &&
                !reported.contains(generation) &&
                (port === null || !same(this.tickets[i].port, port))
            ) {
                continue;
            }
            removed.insert(generation);
            changed.insert(this.tickets[i].fd);
            this.tickets[i].generation = 0;
            count += 1;
        }
        for (const fd of changed) {
            let input: uint64 = 0;
            let output: uint64 = 0;
            for (let i: uint32 = 0; i < this.tickets.len(); i += 1) {
                if (this.tickets[i].fd !== fd) {
                    continue;
                }
                const old = this.tickets[i].generation;
                if (old === 0) {
                    continue;
                }
                const writing = this.tickets[i].writing;
                let current = writing ? output : input;
                if (current === 0) {
                    current = removed.contains(old) ? this.allocate() : old;
                }
                this.tickets[i].generation = current;
                if (writing) {
                    output = current;
                } else {
                    input = current;
                }
            }
            set.change(fd, input, output);
        }
        return count;
    }
}

// The guard remains held through marking and extraction. All registration
// changes finish before the first ticket leaves its original owner.
function take(
    guard: owned<MutexGuard<Book>>,
    set: WaitSet,
    id: uint64,
    port: Endpoint | null,
    tokens: Slice<uint64>,
): origins<Ticket[], never> {
    let batch: Ticket[] = [];
    const count = guard.value.mark(set, id, port, tokens);
    batch.reserve(count);
    for (let i = guard.value.tickets.len(); i > 0; i -= 1) {
        if (guard.value.tickets[i - 1].generation === 0) {
            batch.push(guard.value.tickets.remove(i - 1));
        }
    }
    if (!guard.value.listening()) {
        guard.value.budget = 0;
    }
    return move(batch);
}

class Broker {
    readonly driver: Arc<Mutex<WaitSet | null>>;
    readonly book: Mutex<Book>;
    readonly posts: PostQueue;

    constructor() {
        const driver = new Arc<Mutex<WaitSet | null>>(new Mutex<WaitSet | null>(null));
        this.posts = new PostQueue();
        this.book = new Mutex<Book>(new Book());
        this.driver = move(driver);
    }

    set(): WaitSet {
        let gate = this.driver.value.lock();
        const current: borrow<WaitSet | null> = gate.value;
        if (current !== null) {
            return current.clone();
        }
        const set = new WaitSet();
        gate.value = set.clone();
        return move(set);
    }

    retire(keepPair: boolean): void {
        let gate = this.driver.value.lock();
        const current: borrow<WaitSet | null> = gate.value;
        if (keepPair && current !== null) {
            current.discard();
            return;
        }
        const old = replace(gate.value, null);
        if (old !== null) {
            old.close();
        }
    }
}

function create(): Broker {
    return new Broker();
}

// Only the common executor arms the pair without endpoint interests.
export function arm(): Wake {
    const owner = slot<Broker>(executor, create);
    let guard = owner.value.book.lock();
    if (guard.value.ended) {
        throw new Error("Executor ended");
    }
    owner.value.set().arm();
    guard.value.armed = true;
    return new Wake(owner.value.driver);
}

export function idle(): int64 {
    const owner = slot<Broker>(executor, create);
    let guard = owner.value.book.lock();
    return guard.value.idle;
}

export function handle(): Wake {
    const owner = slot<Broker>(executor, create);
    return new Wake(owner.value.driver);
}

export function wake(handle: Wake): void {
    handle.signal();
}

// A batch is in reverse insertion order. The first report keeps its
// host detail. The report has only one owner, so peers get fresh errors.
function deliver(batch: Ticket[], failure: owned<Error | null>): void {
    if (batch.len() === 0) {
        return;
    }
    const message = failure === null ? null : failure.message;
    batch[batch.len() - 1].resume(move(failure));
    for (let i = batch.len() - 1; i > 0; i -= 1) {
        if (message === null) {
            batch[i - 1].resume(null);
        } else {
            batch[i - 1].resume(new Error(message));
        }
    }
}

function retire(broker: Broker, error: owned<Error | null>, ending: boolean): void {
    let pending: Ticket[] = [];
    let notifications = new Map<uint64, Resume>();
    let keepPair = false;
    {
        let guard = broker.book.lock();
        keepPair = guard.value.armed && error !== null;
        if (ending) {
            guard.value.ended = true;
        }
        guard.value.armed = keepPair;
        pending = replace(guard.value.tickets, []);
        notifications = replace(guard.value.notifications, new Map<uint64, Resume>());
        guard.value.budget = 0;
    }
    if (ending && (broker.posts.retire(true) ?? false)) {
        ring(broker.driver);
    }
    try {
        broker.retire(keepPair);
    } catch (secondary) {
        // Shutdown alone has no earlier registration or driver failure.
        if (error === null) {
            throw move(secondary);
        }
    } finally {
        const message = error === null ? "Executor ended" : error.message;
        for (const entry of notifications) {
            entry.value(new Error(message));
        }
        if (pending.len() > 0) {
            if (error === null) {
                pending[0].resume(new Error(message));
            } else {
                pending[0].resume(move(error));
            }
            for (let i: uint32 = 1; i < pending.len(); i += 1) {
                pending[i].resume(new Error(message));
            }
        }
    }
}

function reserve(broker: Broker): uint64 {
    try {
        let guard = broker.book.lock();
        return guard.value.allocate();
    } catch (error) {
        retire(broker, new Error(error.message), true);
        throw move(error);
    }
}

function register(broker: Broker, ticket: owned<Ticket>): void {
    let armed = false;
    try {
        let guard = broker.book.lock();
        armed = guard.value.armed;
        guard.value.add(broker.set(), move(ticket));
    } catch (error) {
        if (!armed) {
            retire(broker, new Error(error.message), false);
        }
        throw move(error);
    }
}

function withdraw(broker: Broker, id: uint64, port: Endpoint | null): origins<Ticket[], never> {
    try {
        let guard = broker.book.lock();
        if (guard.value.tickets.len() === 0) {
            return [];
        }
        const empty: uint64[] = [];
        return take(move(guard), broker.set(), id, port, empty.slice(0));
    } catch (error) {
        retire(broker, new Error(error.message), false);
        throw move(error);
    }
}

function detach(owner: Weak<Broker>, id: uint64, lease: Lease): void {
    const live = owner.upgrade();
    if (live !== null) {
        withdraw(live.value, id, null);
    }
}

// Resume actions stay in the book. Only this port and a non-reused id
// are copied into the channel. The task owns its detach action.
function removePost(broker: Broker, id: uint64): Resume | null {
    let guard = broker.book.lock();
    const action = guard.value.notifications.remove(id);
    if (!guard.value.listening()) {
        guard.value.budget = 0;
    }
    return move(action);
}

function detachPost(weak: Weak<Broker>, id: uint64): void {
    const owner = weak.upgrade();
    if (owner !== null) {
        removePost(owner.value, id);
    }
}

function registerPost(broker: Broker, id: uint64, resume: owned<Resume>): void {
    // Install the wake reader before the notifying thread gets its port.
    broker.set();
    let guard = broker.book.lock();
    if (guard.value.ended) {
        throw new Error("Executor ended");
    }
    guard.value.notifications.set(id, move(resume));
}

export function posted(): { queue: PostQueue; writer: Wake; ticket: uint64; task: Task<void> } {
    const owner = slot<Broker>(executor, create);
    const weak = owner.downgrade();
    const queue = owner.value.posts.clone();
    const writer = new Wake(owner.value.driver);
    const ticket = reserve(owner.value);
    const task = suspend(
        move((resume: owned<Resume>): void => {
            registerPost(owner.value, ticket, move(resume));
        }),
        move((): void => {
            detachPost(weak, ticket);
        }),
    );
    return { queue: move(queue), writer: move(writer), ticket, task: move(task) };
}

function deliverPosts(broker: Broker): uint32 {
    const ids = broker.posts.take();
    if (ids === null) {
        return 0;
    }
    let count: uint32 = 0;
    for (const id of ids) {
        const resume = removePost(broker, id);
        if (resume === null) {
            continue;
        }
        count += 1;
        resume(null);
    }
    return count;
}

function active(): boolean {
    return true;
}

export function ready(port: Endpoint, writing: boolean): Task<void> {
    return readyWhile(port, writing, active);
}

export function readyWhile(port: Endpoint, writing: boolean, referenced: owned<() => boolean>): Task<void> {
    const owner = slot<Broker>(executor, create);
    const weak = owner.downgrade();
    const lease = acquire(port);
    const fd = descriptor(lease);
    const id = reserve(owner.value);
    return suspend(
        move((resume: owned<Resume>): void => {
            register(owner.value, new Ticket(id, port, fd, writing, move(resume)));
        }),
        move((): void => {
            detach(weak, id, lease);
        }),
        move(referenced),
    );
}

export function cancel(port: Endpoint): void {
    const owner = slot<Broker>(executor, create);
    const batch = withdraw(owner.value, 0, port);
    deliver(batch, new Error("Endpoint closed"));
}

function remaining(timeout: int32, depth: uint32, signals: uint32): uint32 {
    const limit: uint32 = 4294967295;
    if (timeout === 0 && signals === 0 && depth < 32) {
        return 31;
    }
    const turns = depth > limit - signals ? limit : depth + signals;
    return timeout === 0 && turns !== 0 ? turns - 1 : turns;
}

export function wait(timeout: int32, readyDepth: uint32): boolean {
    if (timeout < -1) {
        throw new Error("Invalid wait timeout");
    }
    const owner = slot<Broker>(executor, create);
    let batch: Ticket[] = [];
    let armed = false;
    try {
        {
            let guard = owner.value.book.lock();
            armed = guard.value.armed;
            if (!guard.value.listening()) {
                return false;
            }
            if (timeout === 0 && guard.value.budget !== 0) {
                guard.value.budget -= 1;
                return false;
            }
        }
        const set = owner.value.set();
        // A late post can predate replacement of a failed wake pair.
        const delay = owner.value.posts.pending() ? 0 : timeout;
        const tokens = set.sleep(delay);
        let guard = owner.value.book.lock();
        if (armed && delay !== 0) {
            const delta = set.elapsed();
            if (delta > 0) {
                const limit: int64 = 9223372036854775807;
                const idle = guard.value.idle;
                guard.value.idle = delta > limit - idle ? limit : idle + delta;
            }
        }
        batch = take(move(guard), set, 0, null, tokens.slice(0));
    } catch (error) {
        if (armed) {
            retire(owner.value, new Error(error.message), false);
            throw move(error);
        }
        retire(owner.value, move(error), false);
        return true;
    }
    const postedCount = deliverPosts(owner.value);
    {
        let guard = owner.value.book.lock();
        if (guard.value.listening()) {
            const limit: uint32 = 4294967295;
            const total = batch.len() > limit - postedCount ? limit : batch.len() + postedCount;
            guard.value.budget = remaining(timeout, readyDepth, total);
        }
    }
    deliver(batch, null);
    return true;
}

export function shutdown(): void {
    const owner = slot<Broker>(executor, create);
    retire(owner.value, null, true);
}
