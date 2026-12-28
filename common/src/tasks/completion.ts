import { suspend } from "../tasks";

type Resume = (error: owned<Error | null>) => void;

class Cell {
    generation: uint64;
    latched: boolean;
    pending: Resume | null;

    constructor() {
        this.generation = 0;
        this.latched = false;
        this.pending = null;
    }
}

function detach(cell: Weak<Mutex<Cell>>, generation: uint64): void {
    const live = cell.upgrade();
    if (live === null) return;
    let retired: Resume | null = null;
    {
        using guard = live.value.lock();
        if (guard.value.generation === generation) retired = replace(guard.value.pending, null);
    }
}

function register(cell: owned<Shared<Mutex<Cell>>>, resume: owned<Resume>): () => void {
    let id: uint64 = 0;
    {
        using guard = cell.value.lock();
        if (guard.value.pending !== null) throw new Error("ERR_INVALID_STATE: A wake wait is already outstanding");
        if (!guard.value.latched) {
            guard.value.generation += 1;
            id = guard.value.generation;
            guard.value.pending = move(resume);
            const weak = cell.weak();
            return move((): void => { detach(weak, id); });
        }
        guard.value.latched = false;
    }
    resume(null);
    return (): void => {};
}

export class Wake implements Copyable {
    private readonly cell: Shared<Mutex<Cell>>;

    constructor() { this.cell = new Shared<Mutex<Cell>>(new Mutex<Cell>(new Cell())); }

    wait(): Task<void> {
        const cell = copy(this.cell);
        return suspend(move((resume: owned<Resume>): () => void => register(copy(cell), move(resume))));
    }

    wake(): void {
        let resume: Resume | null = null;
        {
            using guard = this.cell.value.lock();
            resume = replace(guard.value.pending, null);
            if (resume === null) guard.value.latched = true;
        }
        if (resume !== null) resume(null);
    }
}
