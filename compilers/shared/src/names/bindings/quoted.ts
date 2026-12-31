import { PairIndex } from "../../base/identity/pair-index.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { Local } from "../../syntax/nodes/statement.js";
import { ModuleConstant, Parameter, Routine } from "../../syntax/nodes/declaration.js";
import { routineRequirement } from "../../syntax/tokens/declaration-roles.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { GroupedType, TypeApplication } from "../../syntax/nodes/type-syntax.js";
import { parameters } from "./inputs.js";
import { ParameterValue, QuotedValue } from "../declarations/symbol.js";

// The name before `<` in a direct annotation, or null.
export function modeName(syntax: Syntax, parameter: NodeId): NodeId | null {
    const data = syntax.production(parameter);
    const annotation = is<Parameter>(data)
        ? data.annotation
        : is<Local>(data)
          ? data.annotation
          : is<ModuleConstant>(data)
            ? data.annotation
            : null;
    if (annotation === null) {
        return null;
    }
    let node = annotation.of(parameter);
    while (true) {
        const type = syntax.production(node);
        if (is<GroupedType>(type)) {
            node = type.inner.of(node);
        } else {
            return is<TypeApplication>(type) ? type.head.of(node) : null;
        }
    }
}

// Whether the function can have an `ast` parameter: it has a body, and a call names it.
export function takesQuotes(syntax: Syntax, definition: NodeId): boolean {
    const data = syntax.production(definition);
    return is<Routine>(data) && data.body !== null && !data.modifiers.role.same(routineRequirement);
}

// The `ast` parameters. The signature of a function does not have them, so a position in a signature counts the others only.
export class QuotedInputs {
    // The position of the parameter among the `ast` parameters of its function.
    private positions: PairIndex;
    private counts: PairIndex;

    constructor() {
        this.positions = new PairIndex();
        this.counts = new PairIndex();
    }

    // The parameters of a function come in their order.
    mark(this: mut<QuotedInputs>, definition: NodeId, parameter: NodeId): void {
        const before = this.count(definition);
        this.positions.insert(parameter.position, 0, before);
        this.counts.insert(definition.position, before, 0);
    }

    // Whether the program has none.
    none(): boolean {
        return this.positions.count() === 0;
    }

    count(definition: NodeId): uint32 {
        let count: uint32 = 0;
        while (this.counts.lookup(definition.position, count) !== null) {
            count += 1;
        }
        return count;
    }

    position(parameter: NodeId): uint32 | null {
        return this.positions.lookup(parameter.position, 0);
    }

    // The parameter at this position of the signature, or of the `ast` parameters.
    written(syntax: Syntax, definition: NodeId, position: uint32, quoted: boolean): uint32 {
        const list = parameters(syntax, definition);
        if (list === null) {
            throw new Error("Expected a function");
        }
        if (!quoted && this.none()) {
            return position;
        }
        let left = position;
        for (let slot: uint32 = 0; slot < list.count; slot += 1) {
            if ((this.position(syntax.child(definition, list.first + slot)) !== null) !== quoted) {
                continue;
            }
            if (left === 0) {
                return slot;
            }
            left -= 1;
        }
        // Behind the last parameter are the other arguments that it takes.
        if (!quoted) {
            return list.count + left;
        }
        throw new Error("Missing parameter of a function");
    }

    // What the name of the parameter at this place of the source means.
    value(syntax: Syntax, definition: NodeId, slot: uint32): ParameterValue | QuotedValue {
        const list = parameters(syntax, definition);
        const position =
            list === null || this.none() ? null : this.position(syntax.child(definition, list.first + slot));
        return position === null
            ? new ParameterValue(this.signed(syntax, definition, slot))
            : new QuotedValue(position);
    }

    // The position in the signature of the parameter at this place of the source.
    signed(syntax: Syntax, definition: NodeId, slot: uint32): uint32 {
        const list = parameters(syntax, definition);
        if (list === null || this.none()) {
            return slot;
        }
        let position = slot;
        for (let before: uint32 = 0; before < slot && before < list.count; before += 1) {
            if (this.position(syntax.child(definition, list.first + before)) !== null) {
                position -= 1;
            }
        }
        return position;
    }
}
