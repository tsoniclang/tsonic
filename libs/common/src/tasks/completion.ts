import { Rc, Weak } from "../rc";
import { replace } from "../ownership";
import { operators } from "lang:arithmetic";
import { Clone } from "lang:capabilities";
import { Mutex } from "../mutex";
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
    if (live === null) {
        return;
    }
    let retired: Resume | null = null;
    {
        let guard = live.value.lock();
        if (guard.value.generation === generation) {
            retired = replace(guard.value.pending, null);
        }
    }
}

function register(cell: Rc<Mutex<Cell>>, resume: owned<Resume>): void {
    {
        let guard = cell.value.lock();
        if (!guard.value.latched) {
            guard.value.pending = move(resume);
            return;
        }
        guard.value.latched = false;
    }
    resume(null);
}

export class Wake implements Clone {
    private readonly cell: Rc<Mutex<Cell>>;

    private constructor(cell: owned<Rc<Mutex<Cell>>>) {
        this.cell = move(cell);
    }

    [operators.clone](this: Wake): Wake {
        return new Wake(this.cell.clone());
    }

    constructor() {
        this.cell = new Rc<Mutex<Cell>>(new Mutex<Cell>(new Cell()));
    }

    wait(): Task<void> {
        const cell = this.cell.clone();
        let id: uint64 = 0;
        {
            let guard = cell.value.lock();
            if (guard.value.pending !== null) {
                throw new Error("ERR_INVALID_STATE: A wake wait is already outstanding");
            }
            guard.value.generation += 1;
            id = guard.value.generation;
        }
        const weak = cell.downgrade();
        return suspend(
            move((resume: owned<Resume>): void => {
                register(cell, move(resume));
            }),
            move((): void => {
                detach(weak, id);
            }),
        );
    }

    wake(): void {
        let resume: Resume | null = null;
        {
            let guard = this.cell.value.lock();
            resume = replace(guard.value.pending, null);
            if (resume === null) {
                guard.value.latched = true;
            }
        }
        if (resume !== null) {
            resume(null);
        }
    }
}
