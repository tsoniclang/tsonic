import { zeros } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { Outline } from "@program/rows/outline";
import type { Program } from "@program/rows/program";
import { Exits } from "@program/targets/exits";
import { ReleaseFlags } from "@program/targets/flags";
import { Regions } from "@program/targets/regions";
import { Releases } from "@program/targets/releases";
import type { Layout } from "../../layout/layout.js";

export class Plan {
    readonly program: borrow<Program, program>;
    readonly code: borrow<Verified, code>;
    readonly outline: Outline;
    readonly releases: Releases;
    readonly exits: Exits;
    readonly flags: ReleaseFlags;
    readonly regions: Regions;

    constructor(program: Program, code: Verified, layout: Layout) {
        this.program = program;
        this.code = code;
        const outline = new Outline(code.body);
        // A plain shell is already covered by the storage finally of its slot.
        const kept = zeros(code.facts.releases.count());
        const releases = new Releases(code, layout.releasing, kept);
        const exits = new Exits(code, program.types, layout.releasing, releases, outline);
        this.flags = new ReleaseFlags(code, releases, null);
        this.regions = new Regions(code, outline, exits);
        this.exits = move(exits);
        this.outline = move(outline);
        this.releases = move(releases);
    }
}
