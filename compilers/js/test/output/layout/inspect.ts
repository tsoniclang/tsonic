import { Error, type ImplicitlyCopyable, type origins, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { Layout } from "../../../src/layout/layout.js";
import type { JavaScriptRequest } from "../../../src/selection/request.js";

// The unselected types function names the types that the test observes. Its
// parameters must not on their own make those types cross a boundary.
export function inspectLayout(request: JavaScriptRequest): origins<Layout, request> {
    return new Layout(request.program, request.selection, false, false);
}

class Facts implements ImplicitlyCopyable {
    readonly fixed: boolean;
    readonly releases: boolean;
    readonly fails: boolean;
    readonly duty: boolean;
    readonly tagged: boolean;
    readonly tag: uint32;

    constructor(layout: Layout, type: TypeId, duty: boolean) {
        this.duty = duty;
        this.fixed = layout.fixed.fixed(type);
        this.releases = layout.releasing.has(type);
        this.fails = layout.releasing.throws(type);
        this.tagged = layout.shapes.tagged(type);
        this.tag = layout.tags.at(type);
    }
}

export function facts(request: JavaScriptRequest, layout: Layout, position: uint32): Facts {
    for (let i: uint32 = 0; i < request.program.entries(); i += 1) {
        const entry = request.program.entry(i);
        if (entry.name !== "types") {
            continue;
        }
        const inputs = request.program.instance(entry.instance).signature.inputs;
        const input = request.program.input(request.program.at(inputs, position));
        return new Facts(layout, input.type, request.selection.facts.hasDuty(input.type));
    }
    throw new Error("The fixture must name its types");
}
