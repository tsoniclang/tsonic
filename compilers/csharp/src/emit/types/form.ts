import { aggregateType } from "../../layout/typing.js";
import type { Program } from "@program/rows/program";
import type { Shapes } from "../../layout/size.js";
import { Scopes, shapeOf } from "../../layout/scopes.js";
import type { NativeParameter } from "../../layout/scopes.js";
import type { GenericForm } from "../../layout/generic/classes.js";
import { classSubject } from "@program/targets/parameters/subject";
import { ClassType, type TypeId } from "@types/rows/type-rows";
// The declaration of a generic struct.
// The declaration names its own parameters. Every struct that it applies is spelled with them.
export function openForm(shapes: Shapes, form: GenericForm, scopes: mut<Scopes>): void {
    const program: borrow<Program> = shapes.program;
    let names: NativeParameter[] = [];
    for (const name of form.names) {
        names.push(name);
    }
    if (is<ClassType>(program.types.at(form.type).shape)) {
        scopes.open(classSubject(program, form.type), move(names));
        return;
    }
    const pattern = shapeOf(program, shapes.table.definitions, form.type);
    if (pattern === null) {
        throw new Error("Missing the declaration of a generic type");
    }
    scopes.openShape(pattern, move(names));
}

// A struct can be copied if one of its applications can.
export function moveOnly(shapes: Shapes, members: TypeId[]): boolean {
    for (const type of members) {
        if (!aggregateType(shapes, type).moveOnly) {
            return false;
        }
    }
    return true;
}
