import { Mutex } from "../mutex";
import { replace } from "../ownership";
import { Rc, Weak } from "../rc";
import { now } from "platform:clock";
import { TimerHandle } from "../timers";
import { Math } from "../numbers/math";

function bucket(value: uint64): uint32 {
    let shift: uint32 = 0;
    let top = value;
    while (top >= 2048) {
        shift += 1;
        top = top >> 1;
    }
    return uint32(top) + shift * 1024;
}

function upper(index: uint32): uint64 {
    const shift = index < 2048 ? uint32(0) : index / 1024 - 1;
    const left = uint64(index - 1024 * shift) << shift;
    return left | ((uint64(1) << shift) - 1);
}

export class Samples {
    private counts: uint64[];
    private count: uint64;
    private total: float64;
    private squares: float64;
    minimum: uint64;
    maximum: uint64;

    constructor() {
        this.counts = [];
        this.count = 0;
        this.total = 0.0;
        this.squares = 0.0;
        this.minimum = 0x7fffffffffffffff;
        this.maximum = 0;
    }

    add(this: mut<Samples>, value: uint64): void {
        if (value < this.minimum) {
            this.minimum = value;
        }
        if (value > this.maximum) {
            this.maximum = value;
        }
        this.count += 1;
        const difference = float64(value) - this.total;
        this.total += difference / float64(this.count);
        this.squares += difference * (float64(value) - this.total);
        const index = bucket(value);
        if (index >= this.counts.len()) {
            this.counts.resize(index + 1, 0);
        }
        this.counts[index] += 1;
    }

    mean(): float64 {
        return this.count === 0 ? 0.0 / 0.0 : this.total;
    }

    stddev(): float64 {
        return this.count === 0 ? 0.0 / 0.0 : Math.sqrt(this.squares / float64(this.count));
    }

    percentile(percent: float64): float64 {
        const target = Math.ceil((float64(this.count) * percent) / 100.0);
        let total: uint64 = 0;
        for (let i: uint32 = 0; i < this.counts.len(); i += 1) {
            total += this.counts[i];
            if (total === 0 || float64(total) < target) {
                continue;
            }
            const high = upper(i);
            return float64(high > this.maximum ? this.maximum : high);
        }
        return float64(this.maximum);
    }
}

class Monitor {
    last: int64 | null;
    samples: Samples;
    timer: TimerHandle | null;

    constructor() {
        this.last = null;
        this.samples = new Samples();
        this.timer = null;
    }

    tick(this: mut<Monitor>, time: int64): void {
        if (this.timer === null) {
            return;
        }
        const before = this.last;
        this.last = time;
        if (before !== null) {
            this.samples.add(uint64(time - before));
        }
    }
}

function tick(weak: Weak<Mutex<Monitor>>): void {
    const monitor = weak.upgrade();
    if (monitor === null) {
        return;
    }
    let guard = monitor.value.lock();
    guard.value.tick(now(false));
}

export class NativeDelay {
    private readonly resolution: uint32;
    private readonly monitor: Rc<Mutex<Monitor>>;

    constructor(resolution: uint32) {
        this.resolution = resolution;
        this.monitor = new Rc<Mutex<Monitor>>(new Mutex<Monitor>(new Monitor()));
    }

    enable(): boolean {
        let guard = this.monitor.value.lock();
        if (guard.value.timer !== null) {
            return false;
        }
        const weak = this.monitor.downgrade();
        const timer = new TimerHandle(
            move((): void => {
                tick(weak);
            }),
            this.resolution,
            true,
        );
        timer.unref();
        guard.value.last = null;
        guard.value.timer = move(timer);
        return true;
    }

    disable(): boolean {
        let timer: TimerHandle | null = null;
        {
            let guard = this.monitor.value.lock();
            timer = replace(guard.value.timer, null);
        }
        if (timer === null) {
            return false;
        }
        timer.close();
        return true;
    }

    reset(): void {
        let guard = this.monitor.value.lock();
        guard.value.samples = new Samples();
    }

    min(): float64 {
        let guard = this.monitor.value.lock();
        return float64(guard.value.samples.minimum);
    }

    max(): float64 {
        let guard = this.monitor.value.lock();
        return float64(guard.value.samples.maximum);
    }

    mean(): float64 {
        let guard = this.monitor.value.lock();
        return guard.value.samples.mean();
    }

    stddev(): float64 {
        let guard = this.monitor.value.lock();
        return guard.value.samples.stddev();
    }

    percentile(value: float64): float64 {
        let guard = this.monitor.value.lock();
        return guard.value.samples.percentile(value);
    }
}
