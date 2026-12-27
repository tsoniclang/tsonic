import { Id } from "@base/identity/id";
import { ClosureBuild } from "@core/operations/build";
import { Action, EndRemaining, Release, Unclaimed } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { appendRow, createList } from "@platform/list";
import { late, nesting, type Nesting } from "@program/reads/nesting";
import { Outline } from "@program/rows/outline";
import type { Program } from "@program/rows/program";
import { Stays } from "@program/targets/control/stays";
import { project, type Projection, type Retained } from "@program/targets/control/releases";
import type { Releasing } from "@program/targets/releasing";
import type { Shapes } from "../../layout/size.js";
import type { Layout } from "../../layout/layout.js";
import type { Alternatives } from "../../layout/view.js";

import { Prefixes } from "./prefixes.js";

export class Plan {
    readonly prefixes: Prefixes;
    readonly deferredUnpacks: Set<uint32>;
    readonly shapes: borrow<Shapes, layout>;
    readonly releasing: borrow<Releasing, layout>;
    readonly sourceRoot: string;
    readonly test: boolean;
    readonly nesting: Nesting;
    readonly choices: borrow<Alternatives, choices>;
    readonly program: borrow<Program, program>;
    readonly code: borrow<Verified, code>;
    readonly localEnvironments: Set<uint32>;
    readonly outline: Outline;
    readonly projection: Projection;

    constructor(program: Program, code: Verified, layout: Layout, choices: Alternatives, method: uint32) {
        this.shapes = layout.shapes;
        this.releasing = layout.releasing;
        this.sourceRoot = layout.sourceRoot;
        this.test = layout.test;
        this.nesting = nesting(code, late);
        this.choices = choices;
        this.program = program;
        this.code = code;
        this.prefixes = new Prefixes(code);
        this.deferredUnpacks = deferredUnpacks(code);
        this.localEnvironments = localEnvironments(program, code);
        this.outline = new Outline(code.body);
        let kept = createList<Retained>();
        for (let i: uint32 = 0; i < code.releaseCount(); i += 1) {
            const step = code.release(new Id<Release>(i));
            if (step.plain && layout.releasing.has(step.type)) appendRow<Retained>(kept, step.type);
        }
        this.projection = project(program, layout.shapes.selected.bodies, method, kept);
    }
}

function localEnvironments(program: Program, code: Verified): Set<uint32> {
    let result = new Set<uint32>();
    let stays: Stays | null = null;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const row = code.body.row(id).operation;
        if (!is<ClosureBuild>(row) || row.captures.count === 0) continue;
        if (stays === null) stays = new Stays(code);
        if (stays.inside(program, id)) result.add(id.position);
    }
    return move(result);
}

function deferredUnpacks(code: Verified): Set<uint32> {
    let saved = new Set<uint32>();
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const work = code.action(new Id<Action>(i)).work;
        if (!is<EndRemaining>(work)) continue;
        const live = code.remaining(work.parts).live;
        if (is<Unclaimed>(live)) saved.add(live.unpack.position);
    }
    return move(saved);
}
