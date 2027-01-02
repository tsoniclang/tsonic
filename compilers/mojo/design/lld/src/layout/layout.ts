import { Definitions } from "@program/targets/definitions";
import type { ExternalForms } from "@program/targets/external-forms";
import type { Invocation } from "@program/targets/control/bodies";
/** [lld]
 * Owns: Mojo storage and ABI choices using selection.facts.index, contents and outside.
 * Only loans give a struct an origin parameter. The environment of a function value is a block of
 * its own, so a stored function without a captured loan adds none to the types that hold it.
 * Excludes: A separate frame or callable reachability analysis. Read executable content only through selected.body.
 */

import { design } from "../../design.js";
import type { NativeCalls } from "./raising.js";
import { Graph } from "@base/order/graph";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import { type borrow, type origins, type owned, type uint32 } from "@platform/core";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/publication/select";
import type { DemandIndex } from "@program/rows/demand";
import type { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { type TypeContents } from "@program/types/type-contents";
import type { TypeId } from "@types/rows/type-rows";
import { Boxes } from "./box.js";
import { Bits } from "./constant.js";
import { Environments } from "./environment.js";
import { Loans } from "./loan.js";
import { Releasing } from "./release.js";
import { Steps } from "./step.js";
import { Views } from "./view.js";

export class LayoutOrder {
    readonly bodies: borrow<Uint32Vector, bodies>;
    readonly types: borrow<Uint32Vector, types>;
    constructor(bodies: Uint32Vector, types: Uint32Vector) {
        design();
    }
}

export class Layout {
    /** [lld] One shared selection for all host and device output. Use the selected output order to prepare all closure layouts once, including device-only environments. */
    readonly selected: borrow<Selection, selection>;
    readonly source: origins<Definitions, program | selection>;
    readonly demand: borrow<DemandIndex, selection>;
    /** [lld] Selected body rows shared by representation decisions. */
    readonly bodies: borrow<BodyList, selection>;
    readonly contents: borrow<TypeContents, selection>;
    readonly outside: borrow<Outside, selection>;
    readonly boxes: Boxes;
    readonly places: Graph;
    readonly environments: origins<Environments, selection>;
    readonly releasing: origins<Releasing, selection>;
    readonly steps: Steps;
    readonly loans: Loans;
    readonly bits: Bits;
    readonly views: Views;

    readonly native: NativeCalls;

    constructor(
        program: Program,
        selection: Selection,
        externals: owned<NativeCalls>,
        order: LayoutOrder,
        forms: owned<ExternalForms>,
    ) {
        design();
    }

    /** [lld] Whether a thread of its own invokes values of the function type while another value of the type needs the executor of a caller. */
    launched(type: TypeId): boolean {
        design();
    }

    /** [lld] Both transfer selection and emission use the same host body for a direct call. Indirect, device and foreign calls have no direct host body. */
    directBody(call: Invocation): uint32 | null {
        design();
    }

    /** [lld] Whether an owned value of the function type goes to a selected native function. The adapter around that function ends the value, so its release function is needed although the program names no end. */
    handed(type: TypeId): boolean {
        design();
    }

    functionObject(type: TypeId): boolean {
        design();
    }
    reads(type: TypeId): boolean {
        design();
    }
    changes(type: TypeId): boolean {
        design();
    }

    /** [lld] A native struct can supply Copyable for a language copy or a layout that admits bitwise copying. The same guarantee controls the struct declaration, parameter bound and native calls. It does not grant source-level copy rights. */
    copyable(program: Program, type: TypeId): boolean {
        design();
    }

    bitsOnly(type: TypeId): boolean {
        design();
    }

    result(program: Program, body: uint32): TypeId {
        design();
    }

    looped(body: uint32): boolean {
        design();
    }
    valueLooped(type: TypeId): boolean {
        design();
    }
    requirementLooped(program: Program, type: TypeId, position: uint32): boolean {
        design();
    }

    // A type bound cannot provide a selected step or the executor that runs an end.
    typedEnd(type: TypeId): boolean {
        design();
    }

    standaloneEnd(program: Program, type: TypeId): boolean {
        design();
    }

    releaseLooped(type: TypeId): boolean {
        design();
    }
}
