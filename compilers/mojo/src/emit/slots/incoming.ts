import { fixedSlot } from "../types/fixed.js";
import { intrinsicInt } from "../../tree/intrinsic.js";
import { conventionChange, conventionRead, Parameter, SignatureInput } from "../../tree/type.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Slot, SlotId } from "@core/storage/slot";
import type { mut, uint32 } from "@platform/core";
import { concat } from "../../platform/format.js";
import { Binding } from "../../tree/binding.js";
import { type ExpressionId, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import type { Source } from "../frame/source.js";
import { inputForm, loopParameter, valueType, wildcard } from "../types/typing.js";

// Mojo reads the names of its conventions as such in front of an input, also in backticks.
export function inputName(wanted: string | null): string | null {
    if (wanted === null) {
        return null;
    }
    const taken = wanted === "read" || wanted === "imm" || wanted === "mut" || wanted === "out" || wanted === "deinit";
    return taken ? concat(wanted, "_") : wanted;
}

export function inputSlot(source: Source, position: uint32): SlotId {
    return source.code.body.at<Slot>(source.code.body.inputs, position);
}

// The inputs of the function for a body: what the source does not have, the loop, then those of the source.
export class Incoming {
    parameters: IdList<Parameter>;
    // By input of the source.
    bindings: IdList<Binding>;
    readonly loop: ExpressionId | null;
    readonly owner: ExpressionId | null;

    constructor(link: mut<Link>, source: Source, extra: IdList<Parameter>) {
        this.parameters = new IdList<Parameter>();
        this.bindings = new IdList<Binding>();
        for (let position: uint32 = 0; position < extra.count(); position += 1) {
            this.parameters.append(extra.at(position));
        }
        this.loop = link.gpu.device === null && source.looped ? loopParameter(link, this.parameters) : null;
        const elements = source.elements;
        let owner: ExpressionId | null = null;
        for (let position: uint32 = source.method ? 1 : 0; position < source.code.body.inputs.count; position += 1) {
            const id = inputSlot(source, position);
            const slot = source.slot(id);
            if (elements !== null && elements.projects(position)) {
                if (position === elements.first) {
                    const binding = link.tree.bindings.add(new Binding("items"));
                    const type = valueType(link, elements.owner);
                    this.parameters.append(link.tree.parameters.add(new Parameter(conventionChange, binding, type)));
                    owner = reference(link.tree, binding);
                }
                const index = link.tree.bindings.add(new Binding(concat(source.wanted(id) ?? "at", "_index")));
                this.bindings.append(index);
                const type = link.plain(intrinsicInt);
                this.parameters.append(link.tree.parameters.add(new Parameter(conventionRead, index, type)));
                continue;
            }
            const fixed = fixedSlot(link, id);
            const form =
                fixed === null ? inputForm(link, slot.type, slot.content) : new SignatureInput(conventionRead, fixed);
            let name = new Binding(inputName(source.wanted(id)));
            // An explicit imm captures even an unused input. A loop that needs a wildcard already uses requests.
            name.capture = source.visits && slot.content.read() && !wildcard(link, form.type);
            const binding: Id<Binding> = link.tree.bindings.add(name);
            this.bindings.append(binding);
            this.parameters.append(link.tree.parameters.add(new Parameter(form.convention, binding, form.type)));
        }
        this.owner = owner;
    }
}
