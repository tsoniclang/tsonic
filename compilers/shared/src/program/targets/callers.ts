import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Constant } from "../../core/storage/constant.js";
import type { ExternalKey } from "../../core/storage/key.js";
import { is, type uint32 } from "../../platform/core.js";
import { BodyList } from "../rows/body-list.js";
import type { Program } from "../rows/program.js";
import { Outside } from "../types/outside.js";
import { TypeContents } from "../types/type-contents.js";
import { nativeWalks } from "./control/frames.js";
import { Dispatch } from "./selection/dispatch.js";
import { CallScope, Invocations, type Reached } from "./selection/invocations.js";
import type { Selection } from "./selection/selection.js";

export type { Reached } from "./selection/invocations.js";

// Whole-program and selected queries share the same supplier and release graph.
// Only these queries distinguish native traversal storage from unknown code.
export class Callers {
    private readonly calls: Invocations;

    constructor(program: Program, scope: BodyList | Selection) {
        if (is<BodyList>(scope)) {
            const parts = new TypeContents(program);
            const outside = new Outside(program, scope, parts, null);
            const dispatch = new Dispatch(program, scope, null);
            const all = new CallScope(scope, parts, dispatch, outside, false);
            this.calls = new Invocations(program, all, null, nativeWalks);
        } else {
            const selected = new CallScope(scope.bodies, scope.contents, scope.dispatch, scope.outside, false);
            this.calls = new Invocations(program, selected, scope.index, nativeWalks);
        }
    }

    startsTask(): Reached {
        return this.calls.startsTask();
    }
    uses(constants: Uint32Vector, externals: Uint32Vector): Reached {
        return this.calls.uses(constants, externals);
    }
}

export function startsTask(program: Program, selection: Selection): Reached {
    const callers = new Callers(program, selection);
    return callers.startsTask();
}

export function uses(
    program: Program,
    selection: Selection,
    constants: Uint32Vector,
    externals: Uint32Vector,
): Reached {
    let values = zeros(constants.count());
    let providers = zeros(externals.count());
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        if (selection.index.constant(new Id<Constant>(i))) {
            values.replace(i, constants.at(i));
        }
    }
    for (let i: uint32 = 0; i < providers.count(); i += 1) {
        if (selection.index.external(new Id<ExternalKey>(i))) {
            providers.replace(i, externals.at(i));
        }
    }
    const callers = new Callers(program, selection);
    return callers.uses(values, providers);
}
