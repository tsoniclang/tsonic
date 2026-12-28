class Labels {
    depth: uint32;
    counts: Map<string, int64>;
    starts: Map<string, int64>;

    constructor() {
        this.depth = 0;
        this.counts = new Map<string, int64>();
        this.starts = new Map<string, int64>();
    }
}

export class ConsoleState implements Copyable {
    private readonly labels: Shared<Mutex<Labels>>;

    constructor() {
        this.labels = new Shared<Mutex<Labels>>(new Mutex<Labels>(new Labels()));
    }

    depth(): uint32 {
        using guard = this.labels.value.lock();
        return guard.value.depth;
    }

    setDepth(value: uint32): void {
        using guard = this.labels.value.lock();
        guard.value.depth = value;
    }

    count(label: string): int64 | null {
        using guard = this.labels.value.lock();
        return guard.value.counts.get(label);
    }

    setCount(label: string, value: int64): void {
        using guard = this.labels.value.lock();
        guard.value.counts.set(label, value);
    }

    start(label: string): int64 | null {
        using guard = this.labels.value.lock();
        return guard.value.starts.get(label);
    }

    setStart(label: string, value: int64 | null): void {
        using guard = this.labels.value.lock();
        if (value === null) guard.value.starts.remove(label);
        else guard.value.starts.set(label, value);
    }
}
