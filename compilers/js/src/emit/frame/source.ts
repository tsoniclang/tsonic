import {
    Action,
    type Cleanup,
    type End,
    EndValue,
    Install,
    Ordered,
    type Step,
} from "@program/targets/control/cleanup";
import { BindingRef } from "@core/bodies/structure";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { is, move, type mut, type owned, type borrow, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Domain, SelectedBody } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";
import type { Layout } from "../../layout/layout.js";

export function selectedBody(selection: Selection, number: uint32, domain: Domain): borrow<SelectedBody, selection> {
    return selection.body(number, domain);
}

function mark(found: mut<Uint32Vector>, work: End): void {
    if (is<EndValue>(work)) {
        const root = work.value.root;
        if (is<BindingRef>(root)) {
            found.replace(root.position, 1);
        }
    }
}

// The bindings with an end of a value that the remaining work has to write.
function endings(cleanup: Cleanup, count: uint32): Uint32Vector {
    let found = zeros(count);
    for (let i: uint32 = 0; i < rowCount(cleanup.regions); i += 1) {
        const region = rowAt(cleanup.regions, i);
        if (region === null || !is<Ordered>(region.form)) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(region.form.ends); j += 1) {
            mark(found, rowAt(region.form.ends, j).work);
        }
    }
    for (let i: uint32 = 0; i < rowCount(cleanup.generals); i += 1) {
        const steps: borrow<List<Step>> = rowAt(cleanup.generals, i).steps;
        for (let j: uint32 = 0; j < rowCount(steps); j += 1) {
            const step = rowAt(steps, j);
            if (is<Action>(step) && !is<Install>(step.work)) {
                mark(found, step.work);
            }
        }
    }
    return move(found);
}

export class Source {
    private readonly ended: Uint32Vector;
    readonly cleanup: Cleanup;
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly body: borrow<SelectedBody, body>;
    constructor(program: Program, layout: Layout, body: SelectedBody, cleanup: owned<Cleanup>) {
        this.program = program;
        this.layout = layout;
        this.body = body;
        this.ended = endings(cleanup, rowCount(body.bindings));
        this.cleanup = move(cleanup);
    }

    ends(id: BindingRef): boolean {
        return this.ended.at(id.position) !== 0;
    }
}
