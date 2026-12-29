import { Rc } from "../rc";
import { replace } from "../ownership";
import { Mutex } from "../mutex";
import { damaged } from "../host-failure";
import { slot, executor } from "../threads";
import { now } from "platform:clock";
import { eventOwner, offer } from "../events/program";
import { notifyEnding } from "../process/status";
import { arm, wait, shutdown } from "./broker";
import { Port } from "./posts";
import { Turns, Job, Frame, Subscription, Question, Action, Poll, Deliver } from "./turns";

export { Port, post } from "./posts";

type Register = (resume: owned<Deliver>) => void;

class Loop {
    readonly port: Port;
    readonly state: Mutex<Turns>;

    constructor() {
        this.port = new Port(arm());
        this.state = new Mutex<Turns>(new Turns());
    }

    ticket(): uint64 {
        let guard = this.state.lock();
        return guard.value.issue();
    }

    failed(): boolean {
        let guard = this.state.lock();
        return guard.value.failure !== null;
    }

    report(error: owned<Error>, task: boolean): void {
        try {
            offer(move(error), task);
        } catch (failure) {
            let guard = this.state.lock();
            guard.value.failure = move(failure);
        }
    }

    take(id: uint64): Subscription | null {
        let guard = this.state.lock();
        const item = guard.value.waits.remove(id);
        if (item === null) {
            return null;
        }
        guard.value.retire(item);
        return move(item);
    }

    stop(id: uint64): void {
        let frame: Frame | null = null;
        {
            let guard = this.state.lock();
            if (guard.value.running === id) {
                guard.value.stopping = true;
                return;
            }
            frame = guard.value.frames.remove(id);
            if (frame !== null) {
                guard.value.forget(frame);
            }
        }
        if (frame !== null) {
            frame.end();
        }
    }

    private finish(frame: owned<Frame>, complete: boolean): void {
        let ending: Frame | null = null;
        {
            let guard = this.state.lock();
            ending = guard.value.finish(move(frame), complete);
        }
        if (ending !== null) {
            ending.end();
        }
    }

    dispatch(id: uint64): void {
        let frame: Frame | null = null;
        {
            let guard = this.state.lock();
            frame = guard.value.frames.remove(id);
            if (frame !== null) {
                guard.value.begin(id);
            }
        }
        if (frame !== null) {
            let complete = true;
            try {
                complete = frame.resume();
            } finally {
                this.finish(move(frame), complete);
            }
            return;
        }
        let item = this.take(id);
        if (item !== null) {
            item.complete();
        }
    }

    micro(): Rc<Job> | null {
        let guard = this.state.lock();
        if (!guard.value.microtasks.hasValue()) {
            return null;
        }
        return guard.value.microtasks.take();
    }

    admit(): uint32 {
        const posts = this.port.take();
        const time = now(false);
        let guard = this.state.lock();
        if (posts !== null) {
            for (const id of posts) {
                guard.value.admit(id);
            }
        }
        guard.value.due(time);
        return guard.value.depth();
    }

    next(): uint64 {
        let guard = this.state.lock();
        return guard.value.next();
    }

    private ask(id: uint64): boolean {
        let question: Rc<Question> | null = null;
        {
            let guard = this.state.lock();
            question = guard.value.question(id);
        }
        if (question === null) {
            return false;
        }
        try {
            const answer = question.value.ask();
            let guard = this.state.lock();
            return answer && guard.value.pending(id);
        } catch (error) {
            signal(id, move(error));
            return false;
        }
    }

    // null means drain. Zero means recheck owner work without sleeping.
    timeout(): int32 | null {
        let questions: uint64[] | null = null;
        let revision: uint64 = 0;
        {
            let guard = this.state.lock();
            questions = guard.value.questions();
            revision = guard.value.revision;
        }
        let live = false;
        if (questions !== null) {
            for (const id of questions) {
                if (this.ask(id)) {
                    live = true;
                }
                if (this.failed()) {
                    return 0;
                }
            }
        }
        const time = now(false);
        let stalled: uint64 = 0;
        {
            let guard = this.state.lock();
            if (revision !== guard.value.revision || guard.value.depth() !== 0 || guard.value.microtasks.hasValue()) {
                return 0;
            }
            if (!live && !guard.value.live()) {
                return null;
            }
            if (guard.value.producer()) {
                return guard.value.timeout(time);
            }
            stalled = guard.value.claimant();
        }
        if (this.port.pending()) {
            return 0;
        }
        this.stop(stalled);
        throw new Error("No producer for a pending task");
    }

    // Retire one owner at a time. Its end can publish more work.
    retireOne(): boolean {
        let task: uint64 = 0;
        let pending: uint64 = 0;
        let handler: Action | null = null;
        {
            let guard = this.state.lock();
            task = guard.value.firstTask();
            if (task === 0) {
                pending = guard.value.firstWait();
            }
            if (task === 0 && pending === 0) {
                const key = guard.value.firstHandler();
                if (key !== 0) {
                    handler = guard.value.handlers.remove(key);
                }
            }
        }
        if (task !== 0) {
            this.stop(task);
        } else if (pending !== 0) {
            const item = this.take(pending);
            if (item !== null) {
                item.detach();
            }
        } else if (handler !== null) {
            handler();
        } else {
            return false;
        }
        return true;
    }

    private drain(): void {
        let notified = false;
        while (true) {
            try {
                const action = this.micro();
                if (action !== null) {
                    if (this.failed()) {
                        continue;
                    }
                    notified = false;
                    try {
                        action.value.invoke();
                    } catch (error) {
                        this.report(move(error), false);
                    }
                    continue;
                }
                if (!this.failed()) {
                    const depth = this.admit();
                    if (depth !== 0) {
                        wait(0, depth);
                        this.admit();
                        const id = this.next();
                        if (id !== 0) {
                            notified = false;
                            this.dispatch(id);
                        }
                        continue;
                    }
                    const delay = this.timeout();
                    if (this.port.pending()) {
                        continue;
                    }
                    if (delay !== null) {
                        if (delay !== 0) {
                            wait(delay, 0);
                        }
                        continue;
                    }
                    if (!notified) {
                        notified = true;
                        try {
                            notifyEnding(eventOwner(), true, 0);
                        } catch (error) {
                            this.report(move(error), false);
                        }
                        continue;
                    }
                }
                if (this.retireOne()) {
                    continue;
                }
                if (this.port.retire(this.failed())) {
                    return;
                }
            } catch (error) {
                this.report(move(error), true);
            }
        }
    }

    drive(): int32 {
        {
            let guard = this.state.lock();
            if (guard.value.started) {
                throw new Error("Executor already started");
            }
            guard.value.started = true;
        }
        this.drain();
        {
            let guard = this.state.lock();
            guard.value.ended = true;
        }
        try {
            shutdown();
        } catch (error) {
            this.report(move(error), true);
        }
        const code = notifyEnding(eventOwner(), false, this.failed() ? 1 : 0);
        let finalError: Error | null = null;
        {
            let guard = this.state.lock();
            finalError = replace(guard.value.failure, null);
        }
        if (finalError !== null) {
            throw move(finalError);
        }
        return code;
    }
}

function create(): Loop {
    return new Loop();
}

export function port(): Port {
    const owner = slot<Loop>(executor, create);
    return owner.value.port.clone();
}

export function enter(resume: owned<Poll>, end: owned<Action>, main: boolean, independent: boolean): uint64 {
    const owner = slot<Loop>(executor, create);
    const id = owner.value.ticket();
    const frame = new Frame(id, move(resume), move(end), main, independent);
    let guard = owner.value.state.lock();
    guard.value.start(move(frame));
    return id;
}

export function current(): uint64 {
    const owner = slot<Loop>(executor, create);
    let guard = owner.value.state.lock();
    return guard.value.running;
}

// Before returning pending, the adapter has published its worker cell.
export function worker(): void {
    const owner = slot<Loop>(executor, create);
    let guard = owner.value.state.lock();
    if (guard.value.running === 0) {
        throw new Error("No current frame");
    }
    guard.value.awaitingPost = true;
}

export function stop(ticket: uint64): void {
    const owner = slot<Loop>(executor, create);
    owner.value.stop(ticket);
}

export function uncaught(error: owned<Error>): void {
    try {
        const owner = slot<Loop>(executor, create);
        owner.value.report(move(error), false);
    } catch {
        damaged("Executor cannot record an uncaught failure");
    }
}

export function microtask(action: owned<Action>): void {
    const owner = slot<Loop>(executor, create);
    let guard = owner.value.state.lock();
    if (guard.value.ended) {
        throw new Error("Executor ended");
    }
    guard.value.microtasks.push(new Rc<Job>(new Job(move(action))));
}

export function handler(end: owned<Action>): uint64 {
    const owner = slot<Loop>(executor, create);
    let guard = owner.value.state.lock();
    const id = guard.value.issue();
    guard.value.handlers.set(id, move(end));
    return id;
}

export function removeHandler(id: uint64): void {
    const owner = slot<Loop>(executor, create);
    let close: Action | null = null;
    {
        let guard = owner.value.state.lock();
        close = guard.value.handlers.remove(id);
    }
    if (close !== null) {
        close();
    }
}

function signal(id: uint64, error: owned<Error | null>): void {
    const owner = slot<Loop>(executor, create);
    let guard = owner.value.state.lock();
    if (guard.value.pending(id)) {
        guard.value.signal(id, move(error));
    }
}

export function cancel(id: uint64): void {
    const owner = slot<Loop>(executor, create);
    const item = owner.value.take(id);
    if (item !== null) {
        item.detach();
    }
}

function add(loop: Loop, item: owned<Subscription>, due: int64 | null): void {
    let guard = loop.state.lock();
    guard.value.subscribe(move(item), due);
}

export function subscribe(
    register: owned<Register>,
    detach: owned<Action>,
    referenced: owned<Poll | null>,
    deliver: owned<Deliver>,
): uint64 {
    const owner = slot<Loop>(executor, create);
    const id = owner.value.ticket();
    let question: Rc<Question> | null = null;
    if (referenced !== null) {
        question = new Rc<Question>(new Question(move(referenced)));
    }
    const live = question === null;
    add(owner.value, new Subscription(id, move(deliver), move(detach), move(question), live), null);
    try {
        register(
            move((error: owned<Error | null>): void => {
                signal(id, move(error));
            }),
        );
    } catch (error) {
        owner.value.take(id);
        throw move(error);
    }
    return id;
}

function nothing(): void {}

export function timerTicket(): uint64 {
    const owner = slot<Loop>(executor, create);
    return owner.value.ticket();
}

export function timer(id: uint64, delay: uint32, referenced: boolean, deliver: owned<Deliver>): void {
    const owner = slot<Loop>(executor, create);
    const time = now(false);
    const nanos = int64(delay) * 1000000;
    if (time > 9223372036854775807 - nanos) {
        throw new Error("Timer deadline overflow");
    }
    add(owner.value, new Subscription(id, move(deliver), nothing, null, referenced), time + nanos);
}

// The async entry has one claim of its own, even when it awaits an
// unreferenced timer. Accounting shares the same board as ordinary jobs.
export function beginMain(): void {
    const owner = slot<Loop>(executor, create);
    let guard = owner.value.state.lock();
    guard.value.holdMain();
}

export function endMain(failure: owned<Error | null>): void {
    const owner = slot<Loop>(executor, create);
    let guard = owner.value.state.lock();
    guard.value.releaseMain();
    if (failure !== null) {
        guard.value.failure = move(failure);
    }
}

export function run(): int32 {
    const owner = slot<Loop>(executor, create);
    return owner.value.drive();
}
