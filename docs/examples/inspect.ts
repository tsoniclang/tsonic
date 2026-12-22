// Ordinary Tsonic consumer of the public checked graph.
import type { CheckedProgram } from "@tsonic/host";
import type { uint32 } from "tsonic/core";

class Entry {
    readonly name: string;
    readonly result: string;
    readonly exits: uint32;
    readonly cleanups: uint32;
    readonly nodes: uint32;

    constructor(program: CheckedProgram, index: uint32) {
        const fnRead = program.entry(program.entries().at(index));
        const fn = fnRead.value();
        const declarationRead = program.declaration(fn.declaration());
        const declaration = declarationRead.value();
        const sourceRead = program.source(declaration.module());
        const source = sourceRead.value();
        const exitsRead = program.exits(fn.scope(), fn.context());
        const exits = exitsRead.value();
        this.name = fn.name();
        this.result = program.type(fn.resultType()).value().kind();
        this.exits = exits.count();
        this.cleanups = exits.cleanupCount();
        this.nodes = source.nodes().count();
    }
}

export function describeEntry(program: CheckedProgram, index: uint32): Entry {
    return new Entry(program, index);
}

export function isMain(program: CheckedProgram, index: uint32): boolean {
    return program.root().entry().same(program.entries().at(index));
}

class Argument {
    readonly target: string;
    readonly text: string;
    readonly start: uint32;
    readonly end: uint32;
    readonly access: string;
    readonly place: string;

    constructor(target: string, text: string, start: uint32, end: uint32, access: string, place: string) {
        this.target = target;
        this.text = text;
        this.start = start;
        this.end = end;
        this.access = access;
        this.place = place;
    }
}

export function callArgument(program: CheckedProgram, index: uint32, node: uint32, slot: uint32): Argument | null {
    const fnRead = program.entry(program.entries().at(index));
    const fn = fnRead.value();
    const declarationRead = program.declaration(fn.declaration());
    const declaration = declarationRead.value();
    const sourceRead = program.source(declaration.module());
    const source = sourceRead.value();
    const selected = program.use(source.nodes().at(node), fn.context());
    if (!selected.ok()) return null;
    const use = selected.value();
    if (use.kind() !== "SourceCall" || slot >= use.argumentCount()) return null;
    const targetRead = program.entry(use.entry());
    const target = targetRead.value();
    const span = source.node(use.argumentAt(slot)).value().span();
    return new Argument(target.name(), source.text(), span.start(), span.end(), use.argumentAccess(slot), use.argumentPlace(slot));
}
