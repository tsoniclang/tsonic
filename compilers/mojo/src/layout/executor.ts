// LLD 10. Only old runtime providers still keep constants and tasks on Loop.
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { borrow, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Callers, type Reached } from "@program/targets/callers";
import type { Selection } from "@program/targets/selection/selection";
import type { TypeId } from "@types/rows/type-rows";

class RuntimeCalls {
    readonly tasks: Reached;
    readonly kept: Reached;

    constructor(program: Program, selection: Selection, constants: Uint32Vector, externals: Uint32Vector) {
        const callers = new Callers(program, selection);
        this.tasks = callers.startsTask();
        this.kept = callers.uses(constants, externals);
    }
}

// Once selected, the package driver owns every executor edge. In particular
// a fresh transfer must never inherit the enclosing task's execution context.
export class ExecutorDemand {
    private readonly selected: borrow<Selection, selection>;
    private readonly runtime: RuntimeCalls | null;

    constructor(program: Program, selection: Selection, constants: Uint32Vector, externals: Uint32Vector) {
        this.selected = selection;
        const driver = selection.driver;
        const previous = driver.executor === null && driver.start === null && driver.uncaught === null;
        this.runtime = previous ? new RuntimeCalls(program, selection, constants, externals) : null;
    }

    previous(): boolean {
        return this.runtime !== null;
    }

    body(index: uint32): boolean {
        const prior: borrow<RuntimeCalls | null> = this.runtime;
        return (
            this.selected.needsExecutor(index) ||
            (prior !== null && (prior.tasks.body(index) || prior.kept.body(index)))
        );
    }

    value(type: TypeId): boolean {
        const prior: borrow<RuntimeCalls | null> = this.runtime;
        return (
            this.selected.needsExecutorValue(type) ||
            (prior !== null && (prior.tasks.value(type) || prior.kept.value(type)))
        );
    }

    requirement(program: Program, type: TypeId, position: uint32): boolean {
        const id = program.requirementAt(type, position);
        const prior: borrow<RuntimeCalls | null> = this.runtime;
        return (
            this.selected.needsExecutorRequirement(id) ||
            (prior !== null && (prior.tasks.requirement(id) || prior.kept.requirement(id)))
        );
    }

    release(type: TypeId): boolean {
        const prior: borrow<RuntimeCalls | null> = this.runtime;
        return (
            this.selected.needsExecutorRelease(type) ||
            (prior !== null && (prior.tasks.release(type) || prior.kept.release(type)))
        );
    }
}
