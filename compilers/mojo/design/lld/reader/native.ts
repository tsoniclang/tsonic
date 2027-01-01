import { design } from "../design.js";
import { DocModule, DocParameter, DocStruct } from "./document";
import { NativeLink, Requirement } from "./links";

export class Expected {
    readonly convention: string;
    readonly type: string;

    readonly callback: boolean;
    readonly listOfCallbacks: boolean;
    readonly projected: boolean;

    constructor(convention: string, type: string, callback: boolean, listOfCallbacks: boolean, projected: boolean) {
        design();
    }
}

export class Member {
    readonly id: string;
    readonly owner: string;
    readonly name: string;

    constructor(id: string, owner: string, name: string) {
        design();
    }
}

export class Declaration {
    readonly id: string;
    readonly owner: string;
    readonly name: string;
    readonly method: boolean;
    readonly fails: boolean;
    readonly resultPosition: uint32;
    inputs: Expected[];
    readonly result: Expected;
    providers: uint32[];
    rawSpan: boolean;

    constructor(member: Member, method: boolean, fails: boolean, inputs: owned<Expected[]>, result: owned<Expected>) {
        design();
    }

    text(): string {
        design();
    }
}

class Matching {
    chosen: Map<string, string>;
    required: Requirement[];
    input: uint32;
    origins: Set<string>;
    provider: boolean;
    result: boolean;

    constructor() {
        design();
    }
}

function projected(found: string, wanted: string, parameters: DocParameter[], match: mut<Matching>): boolean {
    design();
}

export function fieldProblem(struct: DocStruct, receiver: string, name: string, wanted: string): string | null {
    design();
}

export function structOf(module: DocModule, name: string): borrow<DocStruct | null, module> {
    design();
}

/** [lld] Match each native origin slot to an origin of the same mode. A method
 * or function returns that origin only from a declared provider. Use the
 * documented ref binding or a matching input application. Omit origins from
 * the requirements and ordinals for explicit source type arguments.
 * An input pointer origin written as _ is reported by Mojo doc as origin. Match that spelling in the pointer origin position only, without equating a fixed origin with an inferred one.
 */
export function implement(declaration: Declaration, module: DocModule, binding: NativeLink): NativeLink | string {
    design();
}
