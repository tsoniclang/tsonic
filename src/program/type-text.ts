import type { InstanceId } from "../core/key.js";
import type { DeclarationId } from "../names/declaration.js";
import { type borrow, Error, type uint32 } from "../platform/core.js";
import type { Types } from "../types/formation.js";
import type { TypeId, Variable } from "../types/type-rows.js";
import { longestText, type TypeSource, TypeWriter, writtenType } from "../types/type-text.js";
import type { Program } from "./program.js";

class ProgramSource implements TypeSource {
    private readonly program: borrow<Program, program>;

    constructor(program: Program) { this.program = program; }

    types(): borrow<Types> { return this.program.types; }
    nameOf(declaration: DeclarationId): string { return this.program.rows.nameOfDeclaration(declaration); }
    nameOfParameter(_variable: Variable): string { throw new Error("Open type in a program"); }
}

export function textOfType(program: Program, type: TypeId): string { return writtenType(new ProgramSource(program), type); }

// The name of a function with its closed arguments, for people: `combine<int32, Point>`, `Box<string>.get`.
export function textOfInstance(program: Program, id: InstanceId): string {
    const instance = program.rows.instances.at(id);
    const source = new ProgramSource(program);
    const owner = instance.application.owner;
    const actuals = instance.application.actuals;
    let writer = new TypeWriter<ProgramSource>(longestText, false);
    if (owner !== null) {
        writer.type(source, owner);
        writer.text(".");
    }
    writer.text(instance.name);
    for (let position: uint32 = 0; position < actuals.count; position += 1) {
        writer.text(position === 0 ? "<" : ", ");
        writer.type(source, program.rows.pool.at(actuals, position));
    }
    if (actuals.count !== 0) writer.text(">");
    return writer.result();
}
