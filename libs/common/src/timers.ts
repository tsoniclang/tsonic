import { Rc, Weak } from "./rc";
import { replace } from "./ownership";
import { operators } from "lang:arithmetic";
import { Clone } from "lang:capabilities";
import { Mutex } from "./mutex";
import { start } from "./timers/wait";
import { now } from "platform:clock";
import { background } from "./tasks";
import { Registration } from "./timers/handles";

export function timeoutWait(delay: uint32, referenced: boolean): Task<void> {
    return start(delay, referenced);
}

type Stop = () => void;

class Plan {
    referenced: boolean;
    generation: uint64;
    origin: int64 | null;
    firing: boolean;
    stop: Stop | null;

    constructor() {
        this.referenced = true;
        this.generation = 0;
        this.origin = null;
        this.firing = false;
        this.stop = null;
    }
}

class Alarm {
    readonly plan: origins<Mutex<Plan>, never>;
    readonly life: Registration;
    readonly delay: uint32;
    readonly repeat: boolean;
    readonly callback: origins<() => void, callback>;

    constructor(life: Registration, delay: uint32, repeat: boolean, callback: owned<() => void>) {
        this.plan = new Mutex<Plan>(new Plan());
        this.life = life.clone();
        this.delay = delay;
        this.repeat = repeat;
        this.callback = move(callback);
    }
}

function remaining(delay: uint32, origin: int64, current: int64): uint32 {
    const passed = (current - origin) / int64(1000000);
    return passed >= int64(delay) ? uint32(0) : delay - uint32(passed);
}

async function waitForTurn(
    alarm: owned<Rc<Alarm>>,
    generation: uint64,
    delay: uint32,
    referenced: boolean,
): Task<void> {
    try {
        await start(delay, referenced);
        let retired: Stop | null = null;
        {
            let guard = alarm.value.plan.lock();
            if (guard.value.generation !== generation || alarm.value.life.closed()) {
                return;
            }
            retired = replace(guard.value.stop, null);
            guard.value.firing = true;
            guard.value.origin = null;
        }
        alarm.value.life.invoke(alarm.value.repeat, alarm.value.callback);
        if (alarm.value.life.closed()) {
            return;
        }
        {
            let guard = alarm.value.plan.lock();
            guard.value.firing = false;
        }
        schedule(alarm, false, null);
    } catch (error) {
        if (current(alarm, generation)) {
            alarm.value.life.retire();
        }
        throw move(error);
    }
}

function current(alarm: Rc<Alarm>, generation: uint64): boolean {
    let guard = alarm.value.plan.lock();
    return guard.value.generation === generation;
}

function schedule(alarm: Rc<Alarm>, refresh: boolean, reference: boolean | null): void {
    if (alarm.value.life.closed()) {
        return;
    }
    const time = now(false);
    let stop: Stop | null = null;
    let generation: uint64 = 0;
    let delay = alarm.value.delay;
    let referenced = true;
    {
        let guard = alarm.value.plan.lock();
        if (reference !== null) {
            if (guard.value.referenced === reference) {
                return;
            }
            guard.value.referenced = reference;
        }
        if (refresh) {
            guard.value.origin = time;
        }
        // Changes inside a callback apply to the next tick when it returns.
        if (guard.value.firing) {
            return;
        }
        const origin = guard.value.origin ?? time;
        guard.value.origin = origin;
        delay = remaining(delay, origin, time);
        referenced = guard.value.referenced;
        guard.value.generation += 1;
        generation = guard.value.generation;
        stop = replace(guard.value.stop, null);
    }
    try {
        if (stop !== null) {
            stop();
        }
        const cancel = background(waitForTurn(alarm.clone(), generation, delay, referenced));
        let guard = alarm.value.plan.lock();
        guard.value.stop = move(cancel);
    } catch (error) {
        alarm.value.life.retire();
        throw move(error);
    }
}

export class TimerHandle implements Clone {
    private readonly alarm: Weak<Alarm>;
    private readonly life: Registration;

    private constructor(alarm: owned<Weak<Alarm>>, life: owned<Registration>) {
        this.alarm = move(alarm);
        this.life = move(life);
    }

    [operators.clone](this: TimerHandle): TimerHandle {
        return new TimerHandle(this.alarm.clone(), this.life.clone());
    }

    constructor(callback: owned<() => void>, delay: uint32, repeat: boolean) {
        const life = new Registration();
        const alarm = new Rc<Alarm>(new Alarm(life, delay, repeat, move(callback)));
        this.alarm = alarm.downgrade();
        this.life = move(life);
        schedule(alarm, true, null);
    }

    close(): void {
        if (!this.life.cancel()) {
            return;
        }
        const alarm = this.alarm.upgrade();
        if (alarm === null) {
            return;
        }
        let stop: Stop | null = null;
        {
            let guard = alarm.value.plan.lock();
            stop = replace(guard.value.stop, null);
        }
        if (stop !== null) {
            stop();
        }
    }

    private change(reference: boolean | null): void {
        const alarm = this.alarm.upgrade();
        if (alarm !== null) {
            schedule(alarm, reference === null, reference);
        }
    }

    refresh(): void {
        this.change(null);
    }
    ref(): void {
        this.change(true);
    }
    unref(): void {
        this.change(false);
    }

    hasRef(): boolean {
        const alarm = this.alarm.upgrade();
        if (alarm === null || this.life.closed()) {
            return false;
        }
        let guard = alarm.value.plan.lock();
        return guard.value.referenced;
    }

    isClosed(): boolean {
        return this.life.closed();
    }
    cancelled(): boolean {
        return this.life.wasCancelled();
    }
}
