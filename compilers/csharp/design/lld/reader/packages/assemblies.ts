import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import { Document } from "./document";
import { Members } from "./members";
import { Attributes } from "./attributes";
import { TypeNames } from "./identity";
import { content } from "./digest";

export class Assembly {
    readonly id: string;
    readonly path: string;
    readonly framework: boolean;
    readonly project: boolean;
    readonly raw: boolean;
    readonly memorySafetyV2: boolean;
    readonly content: string;
    readonly doc: Document;
    readonly members: Members;
    readonly attrs: Attributes;
    readonly aliases: Map<string, string>;
    constructor(path: string, trusted: boolean, project: boolean, raw: boolean, data: owned<uint8[]>) {
        design();
    }
}

export class Stamp implements ImplicitlyCopyable {
    readonly identity: string;
    readonly digest: string;
    constructor(identity: string, digest: string) {
        design();
    }
}

export class Assemblies {
    rows: Assembly[];
    spellings: TypeNames;
    remaining: uint32;
    work: uint32;
    constructor(bytes: uint32, work: uint32) {
        design();
    }
    runtime(this: mut<Assemblies>, path: string): Stamp {
        design();
    }

    add(this: mut<Assemblies>, path: string, trusted: boolean): Stamp {
        design();
    }

    source(this: mut<Assemblies>, project: string, raw: boolean, data: owned<uint8[]>): void {
        design();
    }
}
