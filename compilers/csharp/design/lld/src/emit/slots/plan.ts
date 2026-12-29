import { design } from "../../../design.js";
import type { DemandIndex } from "@program/rows/demand";
import type { PlaceId } from "@core/storage/place";
import type { OperationId } from "@core/operations/operation";
import type { Assign } from "../../tree/statement.js";
import { type StartId } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { nesting, type Nesting } from "@program/reads/nesting";
import { Outline } from "@program/rows/outline";
import type { Program } from "@program/rows/program";
import { type Projection } from "@program/targets/control/releases";
import type { Frames } from "@program/targets/control/frames";
import type { Releasing } from "@program/targets/releasing";
import type { Shapes } from "../../layout/size.js";
import type { Layout } from "../../layout/layout.js";
import type { Alternatives } from "../../layout/view.js";

import type { Routine } from "../../tree/routine.js";
import { Prefixes } from "./prefixes.js";

export class Plan {
    readonly placement: Placement;
    readonly prefixes: Prefixes;
    readonly shapes: borrow<Shapes, layout>;
    readonly frames: borrow<Frames, layout>;
    readonly releasing: borrow<Releasing, layout>;
    readonly sourceRoot: string;
    readonly test: boolean;
    readonly nesting: Nesting;
    readonly choices: borrow<Alternatives, choices>;
    readonly program: borrow<Program, program>;
    readonly code: borrow<Verified, code>;
    readonly localCells: Set<uint32>;
    readonly outline: Outline;
    readonly projection: Projection;
    readonly failures: Map<uint32, StartId>;

    constructor(program: Program, code: Verified, layout: Layout, choices: Alternatives, routine: mut<Routine>) {
        design();
    }
}

class Placement {
    owners: Map<uint32, uint32>;
    copies: Map<uint32, PlaceId>;
    inside: Set<uint32>;
    tests: Map<uint32, OperationId>;
    homes: Map<uint32, uint32>;
    stores: Set<uint32>;

    constructor(code: Verified, nesting: Nesting, row: mut<Routine>, outline: Outline, index: DemandIndex) {
        design();
    }

    supply(item: mut<Assign>): void {
        design();
    }
}
