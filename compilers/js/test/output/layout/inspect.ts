import { Id } from "@base/identity/id";
import { libraryGuard, libraryMutex } from "@names/declarations/standard";
import { Error, is, type ImplicitlyCopyable, type origins, type uint32 } from "@platform/core";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { ResourceShape } from "../../../src/layout/model/shape.js";
import { Layout } from "../../../src/layout/layout.js";
import type { JavaScriptRequest } from "../../../src/selection/request.js";

// The unselected types function names the types that the test observes. Its
// parameters must not on their own make those types cross a boundary.
export function inspectLayout(request: JavaScriptRequest, worker: boolean): origins<Layout, request> {
    return new Layout(request.program, request.selection, worker, false);
}

class Facts implements ImplicitlyCopyable {
    readonly fixed: boolean;
    readonly releases: boolean;
    readonly fails: boolean;
    readonly duty: boolean;
    readonly tagged: boolean;
    readonly tag: uint32;
    readonly way: string;
    readonly guard: string | null;

    constructor(layout: Layout, type: TypeId, guard: string | null, duty: boolean) {
        this.guard = guard;
        this.duty = duty;
        this.fixed = layout.fixed.fixed(type);
        this.releases = layout.releasing.has(type);
        this.fails = layout.releasing.throws(type);
        this.tagged = layout.shapes.tagged(type);
        this.tag = layout.tags.at(type);
        this.way = layout.threads.at(type).label;
    }
}

// A guard has no source name. Find the concrete one supplied for a lock.
function guardOf(request: JavaScriptRequest, layout: Layout, type: TypeId): string | null {
    const lock = layout.shapes.at(type);
    if (!is<ResourceShape>(lock) || !lock.library.same(libraryMutex)) {
        return null;
    }
    const payload = lock.payload;
    if (payload === null) {
        return null;
    }
    for (let i: uint32 = 0; i < request.program.types.count(); i += 1) {
        const key = new Id<TypeRow>(i);
        if (!layout.shapes.closed(key)) {
            continue;
        }
        const shape = layout.shapes.at(key);
        if (!is<ResourceShape>(shape) || !shape.library.same(libraryGuard)) {
            continue;
        }
        const inner = shape.payload;
        if (inner !== null && inner.same(payload)) {
            return layout.threads.at(key).label;
        }
    }
    return null;
}

export function facts(request: JavaScriptRequest, layout: Layout, position: uint32): Facts {
    for (let i: uint32 = 0; i < request.program.entries(); i += 1) {
        const entry = request.program.entry(i);
        if (entry.name !== "types") {
            continue;
        }
        const inputs = request.program.instance(entry.instance).signature.inputs;
        const input = request.program.input(request.program.at(inputs, position));
        return new Facts(
            layout,
            input.type,
            guardOf(request, layout, input.type),
            request.selection.hasDuty(input.type),
        );
    }
    throw new Error("The fixture must name its types");
}
