import { IdList } from "@base/identity/list";
import type { InterfaceBuild } from "@core/operations/build";
import type { DeliveryId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { Error, type mut, type uint32 } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { valueName } from "../../layout/model/view.js";
import { concat, decimal } from "../../platform/format.js";
import type { Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import { create, type ExpressionId, list, member, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { Address, content, handed, slotValue, Stored } from "./place.js";
import type { Source } from "../frame/source.js";

// Whether the functions behind the interface need an address of the value inside.
function based(layout: Layout, seen: TypeId): boolean {
    const node = layout.loans.view(seen);
    return node !== null && layout.loans.addressed(node);
}

// The address of the value inside an interface value.
function inside(tree: mut<Tree>, layout: Layout, seen: TypeId, view: ExpressionId): Address {
    const node = layout.loans.view(seen);
    if (node === null) throw new Error("No class is seen through the interface");
    const base = member(tree, view, valueName);
    const known = layout.loans.key(node);
    if (known === null) throw new Error("Missing key of the receiver inside an interface");
    return new Address(base, null, known);
}

// The object of the class in an interface value.
export function viewed(tree: mut<Tree>, layout: Layout, seen: TypeId, view: ExpressionId): ExpressionId {
    if (!based(layout, seen)) return member(tree, view, valueName);
    const address = inside(tree, layout, seen, view);
    return content(tree, address);
}

// The receiver of a function in the table. `node` is null if the interface has no value.
export function receiver(tree: mut<Tree>, layout: Layout, seen: TypeId, view: ExpressionId, node: uint32 | null): Stored {
    if (node === null || !based(layout, seen)) return new Stored(member(tree, view, valueName), null);
    const address = inside(tree, layout, seen, view);
    return handed(tree, layout.loans, address, node);
}

export function memberName(layout: Layout, seen: TypeId, position: uint32): string {
    return layout.views.name(seen, position) ?? concat("member_", decimal(position));
}

export function viewName(program: Program, id: DeliveryId): string {
    const shown = program.classLayout(program.delivery(id).concrete);
    return shown === null ? "view" : concat(shown.name, "_view");
}

export function buildView(frame: mut<Frame>, source: Source, operation: InterfaceBuild): ExpressionId {
    const seen = source.slot(operation.result).type;
    const from = operation.value;
    if (operation.access.mutable() || source.addressed(operation.result) || source.slot(from).content.mutable()) {
        throw new Error("A loan of a class cannot be replaced through an interface");
    }
    const value = slotValue(frame, source, from);
    const target = frame.link.view(operation.delivery, viewName(source.program, operation.delivery));
    const callee = reference(frame.link.tree, target);
    let inputs = new IdList<Expression>();
    if (based(source.layout, seen)) {
        let items = new IdList<Expression>();
        items.append(value);
        inputs.append(list(frame.link.tree, items));
    } else inputs.append(value);
    return create(frame.link.tree, callee, inputs);
}
