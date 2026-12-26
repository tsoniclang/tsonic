import type { Operation } from "@core/operations/operation";
import { Id } from "@base/identity/id";
import { Release, type ReleaseStep } from "@core/bodies/release";
import type { Alternatives } from "../../layout/view.js";
import { ClosureBuild } from "@core/operations/build";
import { lateNesting, type Nesting } from "@program/reads/nesting";
import { Stays } from "@program/targets/stays";
import { zeros } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { Outline } from "@program/rows/outline";
import type { Program } from "@program/rows/program";
import { Exits } from "@program/targets/exits";
import { ReleaseFlags } from "@program/targets/flags";
import { Regions } from "@program/targets/regions";
import { Releases } from "@program/targets/releases";
import type { Releasing } from "@program/targets/releasing";
import type { Shapes } from "../../layout/size.js";
import type { Layout } from "../../layout/layout.js";

export class Plan {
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
    readonly releases: Releases;
    readonly exits: Exits;
    readonly flags: ReleaseFlags;
    readonly regions: Regions;

    constructor(program: Program, code: Verified, layout: Layout, choices: Alternatives) {
        this.shapes = layout.shapes;
        this.releasing = layout.releasing;
        this.sourceRoot = layout.sourceRoot;
        this.test = layout.test;
        this.nesting = lateNesting(layout.contents, code);
        this.choices = choices;
        this.program = program;
        this.code = code;
        this.localEnvironments = localEnvironments(code);
        const outline = new Outline(code.body);
        // An owned part can have target storage and no language hook.
        let kept = zeros(code.facts.releases.count());
        for (let i: uint32 = 0; i < code.facts.releases.count(); i += 1) {
            const step = code.facts.releases.at(new Id<ReleaseStep>(i));
            if (is<Release>(step) && step.plain && layout.releasing.has(step.type)) kept.replace(i, 1);
        }
        const releases = new Releases(code, layout.releasing, kept);
        const exits = new Exits(code, program.types, layout.releasing, releases, outline);
        this.flags = new ReleaseFlags(code, releases, null);
        this.regions = new Regions(code, outline, exits);
        this.exits = move(exits);
        this.outline = move(outline);
        this.releases = move(releases);
    }
}

function localEnvironments(code: Verified): Set<uint32> {
    let result = new Set<uint32>();
    let stays: Stays | null = null;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const row: borrow<Operation> = code.body.rows.operations.at(id).operation;
        if (!is<ClosureBuild>(row) || row.captures.count === 0) continue;
        if (stays === null) stays = new Stays(code.body);
        if (stays.inside(id)) result.add(id.position);
    }
    return move(result);
}
