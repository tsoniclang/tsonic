// What shared publishes about generic code, in one place. The program is read once, before the first C# type has a name.
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Requirements } from "@program/targets/needs/carry";
import type { WrittenDefinitions } from "@program/targets/needs/supply";
import type { Operations } from "./operation.js";

export class GenericSources {
    readonly program: borrow<Program, program>;
    readonly definitions: borrow<Definitions, definitions>;
    readonly natives: borrow<Operations, natives>;
    readonly requirements: borrow<Requirements, requirements>;
    readonly written: borrow<WrittenDefinitions, written>;

    constructor(
        program: Program,
        definitions: Definitions,
        natives: Operations,
        requirements: Requirements,
        written: WrittenDefinitions,
    ) {
        this.program = program;
        this.definitions = definitions;
        this.natives = natives;
        this.requirements = requirements;
        this.written = written;
    }
}
