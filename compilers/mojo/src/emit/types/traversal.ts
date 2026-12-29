import { intrinsicSelf, intrinsicBool } from "../../tree/intrinsic.js";
import {
    Associated,
    SignatureInput,
    conventionChange,
    conventionOwn,
    conventionRead,
    MethodType,
    Outcome,
    Parameter,
    type Type,
} from "../../tree/type.js";
import { Method } from "../../tree/item.js";
import { SequenceBody, AsyncSequence, type SelectedBody } from "@program/targets/control/bodies";
import { is, Error, move, type mut, type uint32 } from "@platform/core";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { concat, decimal } from "../../platform/format.js";
import { runtimeFailure } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { Routine } from "../../tree/routine.js";
import type { Expression } from "../../tree/expression.js";
import { type ExpressionId, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function inputField(position: uint32): string {
    return concat("input_", decimal(position));
}

// Take the address once. Unpack only after a consumer has taken ownership.
// The caller's cell is empty before the first callback or producer effect.
function visitor(link: mut<Link>, item: Id<Type>, result: Id<Type>, loop: Id<Type>): Id<Type> {
    const first = new SignatureInput(conventionRead, loop);
    let tail = new IdList<Parameter>();
    const name = link.tree.bindings.add(new Binding("item"));
    tail.append(link.tree.parameters.add(new Parameter(conventionOwn, name, item)));
    const params = link.tree.parameters.run(tail);
    return link.plain(new MethodType(first, params, new Outcome(result, null), false));
}

// The call and the dispatch method share the complete visitor signature.
export class Consumer {
    readonly generic: Parameter;
    readonly loop: ExpressionId;
    readonly binding: Id<Binding>;
    readonly visit: ExpressionId;
    readonly stopped: ExpressionId;

    constructor(link: mut<Link>, parameters: mut<IdList<Parameter>>) {
        const self = link.plain(intrinsicSelf);
        const executor = link.plain(new Associated(self, "Executor"));
        const item = link.plain(new Associated(self, "T"));
        const name = link.tree.bindings.add(new Binding("loop"));
        parameters.append(link.tree.parameters.add(new Parameter(conventionRead, name, executor)));
        this.loop = reference(link.tree, name);
        const result = link.plain(intrinsicBool);
        const bound = visitor(link, item, result, executor);
        const generic = link.tree.bindings.add(new Binding("Visit"));
        this.generic = new Parameter(conventionRead, generic, bound);
        const action = link.plain(generic);
        this.binding = link.tree.bindings.add(new Binding("visit"));
        parameters.append(link.tree.parameters.add(new Parameter(conventionRead, this.binding, action)));
        this.visit = reference(link.tree, this.binding);
        const stop = link.tree.bindings.add(new Binding("stopped"));
        parameters.append(link.tree.parameters.add(new Parameter(conventionChange, stop, result)));
        this.stopped = reference(link.tree, stop);
    }

    arguments(first: ExpressionId): IdList<Expression> {
        let args = new IdList<Expression>();
        args.append(first);
        args.append(this.loop);
        args.append(this.visit);
        args.append(this.stopped);
        return move(args);
    }

    routine(link: mut<Link>, inputs: IdList<Parameter>, block: Block): Routine {
        const run = link.tree.parameters.run(inputs);
        const failure = link.runtimeType(runtimeFailure);
        let routine = new Routine(run, new Outcome(null, failure), block, false, null);
        routine.generic = this.generic;
        return routine;
    }
}

export function traversal(body: SelectedBody, step: Routine): Method {
    const form = body.form;
    if (!is<SequenceBody>(form) && !is<AsyncSequence>(form)) {
        throw new Error("Expected a selected producer");
    }
    return new Method("step", conventionChange, null, step);
}
