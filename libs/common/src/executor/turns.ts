import { Rc } from "../rc";
import { replace } from "../ownership";
import { Map, Set } from "../collections";
import { Queue } from "../collections/queue";
import { Deadlines } from "./deadlines";

export type Action = () => void;
export type Poll = () => boolean;
export type Deliver = (error: owned<Error | null>) => void;

export class Frame {
    readonly ticket: uint64;
    readonly resume: origins<Poll, resume>;
    readonly end: origins<Action, end>;
    readonly main: boolean;
    readonly independent: boolean;
    queued: boolean;
    worker: boolean;

    constructor(ticket: uint64, resume: owned<Poll>, end: owned<Action>, main: boolean, independent: boolean) {
        this.ticket = ticket;
        this.resume = move(resume);
        this.end = move(end);
        this.main = main;
        this.independent = independent;
        this.queued = false;
        this.worker = false;
    }
}

export class Job {
    readonly invoke: origins<Action, invoke>;

    constructor(invoke: owned<Action>) {
        this.invoke = move(invoke);
    }
}

export class Question {
    readonly ask: origins<Poll, ask>;

    constructor(ask: owned<Poll>) {
        this.ask = move(ask);
    }
}

export class Subscription {
    readonly ticket: uint64;
    readonly deliver: origins<Deliver, deliver>;
    readonly detach: origins<Action, detach>;
    readonly question: Rc<Question> | null;
    readonly live: boolean;
    signalled: boolean;
    error: Error | null;

    constructor(
        ticket: uint64,
        deliver: owned<Deliver>,
        detach: owned<Action>,
        question: owned<Rc<Question> | null>,
        live: boolean,
    ) {
        this.ticket = ticket;
        this.deliver = move(deliver);
        this.detach = move(detach);
        this.question = move(question);
        this.live = live;
        this.signalled = false;
        this.error = null;
    }

    complete(this: mut<Subscription>): void {
        try {
            this.detach();
        } catch (error) {
            this.error = move(error);
        }
        this.deliver(replace(this.error, null));
    }
}

export class Turns {
    private serial: uint64;
    private claims: uint64;
    holdingMain: boolean;
    private workers: uint32;
    frames: Map<uint64, Frame>;
    waits: Map<uint64, Subscription>;
    private pendingQuestions: Set<uint64>;
    private ready: Queue<uint64>;
    private deadlines: Deadlines;
    microtasks: Queue<Rc<Job>>;
    handlers: Map<uint64, Action>;
    main: uint64;
    running: uint64;
    stopping: boolean;
    awaitingPost: boolean;
    failure: Error | null;
    started: boolean;
    ended: boolean;
    revision: uint64;

    constructor() {
        this.serial = 0;
        this.claims = 0;
        this.holdingMain = false;
        this.workers = 0;
        this.frames = new Map<uint64, Frame>();
        this.waits = new Map<uint64, Subscription>();
        this.pendingQuestions = new Set<uint64>();
        this.ready = new Queue<uint64>();
        this.deadlines = new Deadlines();
        this.microtasks = new Queue<Rc<Job>>();
        this.handlers = new Map<uint64, Action>();
        this.main = 0;
        this.running = 0;
        this.stopping = false;
        this.awaitingPost = false;
        this.failure = null;
        this.started = false;
        this.ended = false;
        this.revision = 0;
    }

    issue(this: mut<Turns>): uint64 {
        if (this.ended) {
            throw new Error("Executor ended");
        }
        if (this.serial === 18446744073709551615) {
            throw new Error("Executor tickets exhausted");
        }
        this.serial += 1;
        return this.serial;
    }

    start(this: mut<Turns>, frame: owned<Frame>): void {
        if (frame.main && this.main !== 0) {
            throw new Error("Main already pending");
        }
        const id = frame.ticket;
        if (frame.main) {
            this.main = id;
        }
        if (frame.main || frame.independent) {
            this.claims += 1;
        }
        this.frames.set(id, move(frame));
        this.admit(id);
    }

    admit(this: mut<Turns>, id: uint64): void {
        // Frame and subscription tickets share a non-reusing counter.
        // signal ignores a detached or already signalled subscription.
        if (!this.frames.containsKey(id)) {
            this.signal(id, null);
            return;
        }
        if (this.frames[id].queued) {
            return;
        }
        this.ready.push(id);
        this.frames[id].queued = true;
        if (this.frames[id].worker) {
            this.frames[id].worker = false;
            this.workers -= 1;
        }
    }

    begin(this: mut<Turns>, id: uint64): void {
        this.running = id;
        this.stopping = false;
        this.awaitingPost = false;
    }

    forget(this: mut<Turns>, frame: Frame): void {
        if (frame.worker) {
            this.workers -= 1;
        }
        if (frame.main) {
            this.main = 0;
        }
        if (frame.main || frame.independent) {
            this.claims -= 1;
        }
    }

    finish(this: mut<Turns>, frame: owned<Frame>, complete: boolean): origins<Frame | null, frame> {
        this.running = 0;
        if (this.stopping || complete) {
            this.forget(frame);
            return move(frame);
        }
        let next = move(frame);
        next.queued = false;
        next.worker = this.awaitingPost;
        if (this.awaitingPost) {
            this.workers += 1;
        }
        const id = next.ticket;
        this.frames.set(id, move(next));
        return null;
    }

    subscribe(this: mut<Turns>, item: owned<Subscription>, deadline: int64 | null): void {
        const id = item.ticket;
        if (deadline !== null) {
            this.deadlines.add(id, deadline);
        }
        if (item.question !== null) {
            this.pendingQuestions.insert(id);
        }
        if (item.live) {
            this.claims += 1;
        }
        this.waits.set(id, move(item));
        this.revision += 1;
    }

    pending(id: uint64): boolean {
        return this.waits.containsKey(id) && !this.waits[id].signalled;
    }

    signal(this: mut<Turns>, id: uint64, error: owned<Error | null>): void {
        if (!this.pending(id)) {
            return;
        }
        this.ready.push(id);
        this.waits[id].error = move(error);
        this.waits[id].signalled = true;
        if (this.waits[id].question !== null) {
            this.pendingQuestions.remove(id);
        }
        this.revision += 1;
    }

    retire(this: mut<Turns>, item: Subscription): void {
        this.deadlines.remove(item.ticket);
        if (!item.signalled && item.question !== null) {
            this.pendingQuestions.remove(item.ticket);
        }
        if (item.live) {
            this.claims -= 1;
        }
        this.revision += 1;
    }

    due(this: mut<Turns>, time: int64): void {
        while (true) {
            const id = this.deadlines.elapsed(time);
            if (id === 0) {
                return;
            }
            this.signal(id, null);
        }
    }

    timeout(time: int64): int32 {
        return this.deadlines.timeout(time);
    }
    depth(): uint32 {
        return this.ready.len();
    }
    next(this: mut<Turns>): uint64 {
        return this.ready.hasValue() ? this.ready.take() : 0;
    }
    holdMain(this: mut<Turns>): void {
        this.holdingMain = true;
    }
    releaseMain(this: mut<Turns>): void {
        this.holdingMain = false;
    }
    live(): boolean {
        return this.holdingMain || this.claims !== 0;
    }
    producer(): boolean {
        return this.waits.len() !== 0 || this.workers !== 0;
    }

    questions(): uint64[] | null {
        if (this.pendingQuestions.len() === 0) {
            return null;
        }
        let ids: uint64[] = [];
        ids.reserve(this.pendingQuestions.len());
        for (const id of this.pendingQuestions) {
            ids.push(id);
        }
        return move(ids);
    }

    question(id: uint64): Rc<Question> | null {
        if (!this.pending(id)) {
            return null;
        }
        const value: borrow<Rc<Question> | null> = this.waits[id].question;
        if (value === null) {
            return null;
        }
        return value.clone();
    }

    claimant(): uint64 {
        if (this.main !== 0) {
            return this.main;
        }
        for (const row of this.frames) {
            if (row.value.independent) {
                return row.key;
            }
        }
        throw new Error("Missing task for a live claim");
    }

    firstTask(): uint64 {
        if (this.main !== 0) {
            return this.main;
        }
        for (const row of this.frames) {
            return row.key;
        }
        return 0;
    }

    firstWait(): uint64 {
        for (const row of this.waits) {
            return row.key;
        }
        return 0;
    }

    firstHandler(): uint64 {
        for (const row of this.handlers) {
            return row.key;
        }
        return 0;
    }
}
