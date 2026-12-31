import { Id } from "@base/identity/id";
import type { InstanceKey } from "@core/storage/key";
import type { Instance } from "@core/bodies/function";
import type { Program } from "@program/rows/program";
import { type borrow, Error, is, move, type owned, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import { siteOf } from "@program/targets/refusal";
import { textOfInstance, textOfType } from "@program/types/type-text";
import { writeHelpers } from "../../../src/emit/adapters/helper.js";
import { itemSite, Link } from "../../../src/emit/frame/link.js";
import { Layout } from "../../../src/layout/layout.js";
import type { JavaScriptRequest } from "../../../src/selection/request.js";
import { Export } from "../../../src/tree/module.js";
import { links, print } from "../../support/numbers.js";

class Problem {
    readonly name: string;
    readonly subject: string;
    readonly source: string;
    readonly start: uint32;
    readonly cause: Error;

    constructor(name: string, subject: string, source: string, start: uint32, cause: owned<Error>) {
        this.name = name;
        this.subject = subject;
        this.source = source;
        this.start = start;
        this.cause = move(cause);
    }
}

// Only the request for a helper is artificial. Preserve the inputs of
// the private diagnostic formatter if a field has no copy.
export function requestCopy(request: JavaScriptRequest): string | Problem {
    const program: borrow<Program> = request.program;
    const layout = new Layout(program, request.selection, false, false);
    const linked = links(request);
    let link = new Link(program, linked, 0, request.selection.facts.names);
    const id = rowAt(request.selection.facts.entries, 0).instance;
    const instance: borrow<Instance> = program.instance(id);
    link.begin(program, id);
    const input = program.input(program.at(instance.signature.inputs, 0));
    const binding = link.copy(input.type);
    try {
        writeHelpers(link, program, layout);
    } catch (error) {
        const item = link.cause();
        const type = link.subject;
        if (!is<Id<InstanceKey>>(item) || !item.same(id) || type === null) {
            throw new Error("Lost the copy request");
        }
        const site = itemSite(program, item);
        const expected = siteOf(program, instance.origin);
        if (
            site.instance !== expected.instance ||
            site.source !== expected.source ||
            site.start !== expected.start ||
            site.end !== expected.end
        ) {
            throw new Error("Lost the request site");
        }
        return new Problem(
            textOfInstance(program, item),
            textOfType(program, type),
            site.source,
            site.start,
            move(error),
        );
    }
    link.item(new Export(binding, "copied"));
    return print(link);
}

export function inputTag(request: JavaScriptRequest, position: uint32): uint32 {
    const layout = new Layout(request.program, request.selection, false, false);
    const id = rowAt(request.selection.facts.entries, 0).instance;
    const inputs = request.program.instance(id).signature.inputs;
    const type = request.program.input(request.program.at(inputs, position)).type;
    return layout.tags.at(type);
}
