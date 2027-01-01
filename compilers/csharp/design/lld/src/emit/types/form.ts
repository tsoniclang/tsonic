import { design } from "../../design.js";
import type { Shapes } from "../../layout/size.js";
import { Scopes } from "../../layout/scopes.js";
import type { GenericForm } from "../../layout/generic/classes.js";
import { type TypeId } from "@types/rows/type-rows";

export function openForm(shapes: Shapes, form: GenericForm, scopes: mut<Scopes>): void {
    design();
}

export function moveOnly(shapes: Shapes, members: TypeId[]): boolean {
    design();
}
