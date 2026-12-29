import {
    type Forward,
    Submissions,
    type Expression as SelectedExpression,
    type Invocation,
} from "@program/targets/control/bodies";
import { type borrow, is, type uint32, type mut } from "@platform/core";
import { Id } from "@base/identity/id";
import { rowAt, rowCount } from "@platform/list";
import { runtimeKnown } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { applied } from "./apply.js";
import { invoke1, member, reference, truth, type ExpressionId } from "../frame/expression.js";
import { environmentType, objectName } from "../types/environment.js";
import { environment } from "../types/fixed.js";
import { nativeCallee } from "./foreign.js";
import type { Link } from "../frame/link.js";
import type { Frame } from "../frame/frame.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { ExternalId } from "@core/storage/key";

export function prepareLibrary(
    frame: mut<Frame>,
    call: Invocation,
    values: mut<IdList<Expression>>,
    target: ExternalId,
    expression: SelectedExpression,
): ExpressionId {
    const kernel: borrow<Forward | Submissions | null> = expression.kernel;
    const signature = frame.link.program.external(target).signature;
    const first: uint32 = signature.receiver ? 1 : 0;
    if (kernel !== null && is<Submissions>(kernel)) {
        for (let i: uint32 = 0; i < rowCount(kernel.launches); i += 1) {
            const chosen = rowAt(kernel.launches, i);
            if (chosen === null) {
                continue;
            }
            const index = frame.link.layout.selected.facts.kernels.launches.at(chosen).position;
            const argument = values.at(i + first);
            const adapted = kernelValue(frame.link, target, index, argument);
            const ready = frame.temporary(adapted, false);
            values.replace(i + first, ready);
        }
    }
    const object = signature.receiver ? values.at(0) : null;
    return nativeCallee(frame.link, target, object);
}

// The host adapter borrows the environment only until submit has encoded its values.
function kernelValue(link: mut<Link>, target: ExternalId, index: uint32, value: ExpressionId): ExpressionId {
    let known = link.gpu.submissions.lookup(index, 0);
    if (known === null) {
        known = link.tree.bindings.add(new Binding("Submission")).position;
        link.gpu.submissions.insert(index, 0, known);
        link.gpu.providers.insert(index, 0, target.position);
    }
    const constructor = reference(link.tree, new Id<Binding>(known));
    const entry = rowAt(link.program.kernels.launches, index).entry;
    const id = environment(link, link.layout.selected.facts.kernels.deviceNumber(entry));
    if (id === null) {
        const empty = truth(link.tree, false);
        return invoke1(link.tree, constructor, empty);
    }
    const object = member(link.tree, value, objectName);
    const form = environmentType(link, id);
    const pointer = applied(link, runtimeKnown, form, object);
    return invoke1(link.tree, constructor, pointer);
}
