import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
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

function register(cell: Shared<Mutex<Cell>>, resume: owned<Resume>): void {
    {
        using guard = cell.value.lock();
        if (!guard.value.latched) {
            guard.value.pending = move(resume);
            return;
        }
        guard.value.latched = false;
    }
    resume(null);
}

export class Wake implements Copyable {
    private readonly cell: Shared<Mutex<Cell>>;

    constructor() { this.cell = new Shared<Mutex<Cell>>(new Mutex<Cell>(new Cell())); }

    wait(): Task<void> {
        const cell = copy(this.cell);
        let id: uint64 = 0;
        {
            using guard = cell.value.lock();
            if (guard.value.pending !== null) throw new Error("ERR_INVALID_STATE: A wake wait is already outstanding");
            guard.value.generation += 1;
            id = guard.value.generation;
        }
        const weak = cell.weak();
        return suspend(
            move((resume: owned<Resume>): void => { register(cell, move(resume)); }),
            move((): void => { detach(weak, id); })
        );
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
