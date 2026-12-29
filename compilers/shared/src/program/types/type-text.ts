import type { InstanceId, InstanceKey } from "../../core/storage/key.js";
import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, Error, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { DeclaredSource, unnamed } from "../../signatures/relations/declared-text.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, Variable } from "../../types/rows/type-rows.js";
import { longestText, type TypeSource, TypeWriter, writtenType } from "../../types/relations/type-text.js";
import type { Program } from "../rows/program.js";

class ProgramSource implements TypeSource {
    private readonly program: borrow<Program, program>;

    constructor(program: Program) {
        this.program = program;
    }

    types(): borrow<Types> {
        return this.program.types;
    }
    nameOf(declaration: DeclarationId): string {
        return this.program.rows.nameOfDeclaration(declaration);
    }
    nameOfParameter(_variable: Variable): string {
        throw new Error("Open type in a program");
    }
}

export function textOfType(program: Program, type: TypeId): string {
    return writtenType(new ProgramSource(program), type);
}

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
    if (actuals.count !== 0) {
        writer.text(">");
    }
    return writer.result();
}

// A function with its closed types, for a person who writes the package `reader`: `print<int32[]>`, `Box<string>.get`.
export function appliedText(bindings: Bindings, headers: Headers, key: InstanceKey, reader: string): string {
    const source = new DeclaredSource(bindings, headers, reader);
    let writer = new TypeWriter<DeclaredSource>(longestText, true);
    const hidden = source.hidden(key.declaration());
    if (hidden === null && key.owner !== null) {
        writer.type(source, key.owner);
        writer.text(".");
    }
    writer.text(
        hidden === null
            ? spelling(bindings.syntax(), bindings.nameNode(key.declaration()))
            : unnamed("a function of `", hidden),
    );
    for (let slot: uint32 = 0; slot < key.actuals.count; slot += 1) {
        writer.text(slot === 0 ? "<" : ", ");
        writer.type(source, headers.types().argument(key.actuals, slot));
    }
    if (key.actuals.count !== 0) {
        writer.text(">");
    }
    return writer.result();
}
