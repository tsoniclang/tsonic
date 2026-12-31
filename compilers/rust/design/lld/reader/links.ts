/** [lld]
 * Owns: Inspection of selected native packages for links.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import type { Form } from "./signatures";

/** [lld] Match a standard library by both its package name and reserved inspection identity, including the separator before the digest. */
export function standardInstance(instance: string, name: string): boolean {
    design();
}

export class Fact {
    readonly subject: string;
    readonly position: uint32;
    readonly name: string;
    readonly value: string;
    readonly other: string;

    constructor(subject: string, position: uint32, name: string, value: string, other: string) {
        design();
    }
}

export class Link {
    path: string;
    home: string;
    fields: {
        source: string;
        native: string;
        type: string;
        storage: string;
    }[];
    conversions: string[];
    addressForms: string[];
    proven: Set<string>;
    cloneOn: uint32[];
    requiresDuring: uint32[];
    traits: string[];
    bounds: string[];
    inputs: string[];
    names: string[];
    parameters: string[];
    arguments: string[];
    result: string;
    immediate: string;
    error: string;
    plain: boolean;
    waits: boolean;
    receiver: boolean;
    unsafe: boolean;

    constructor(path: string) {
        design();
    }

    copy(): Link {
        design();
    }
}

export class InputShape implements Copy {
    readonly text: string | null;
    readonly kind: string | null;

    constructor(text: string | null, kind: string | null) {
        design();
    }
}

export class Binding implements Copy {
    readonly id: string;
    readonly owner: string | null;
    readonly name: string;
    readonly form: string;
    readonly arity: uint32;

    constructor(id: string, owner: string | null, name: string, form: string, arity: uint32) {
        design();
    }
}

export class Item {
    readonly id: string;
    readonly name: string;
    readonly path: string;
    readonly owner: string;
    text: string;
    type: boolean;
    equality: boolean;
    field: string;
    fieldForm: string;
    pointer: boolean;
    dependencies: string[];
    facts: Fact[];
    nativeFile: boolean;
    binding: Binding | null;
    constructs: boolean;
    link: Link;
    bindingOnly: string;
    reason: string;
    signature: InputShape[] | null;

    constructor(instance: string, name: string, path: string, owner: string) {
        design();
    }

    requiresForm(this: mut<Item>, form: Form): void {
        design();
    }

    requiresTypes(this: mut<Item>, paths: string[]): void {
        design();
    }

    whole(this: mut<Item>, name: string, value: string): void {
        design();
    }

    operation(this: mut<Item>, fails: boolean): void {
        design();
    }
}

export class Omission {
    readonly id: string;
    readonly owner: string;
    readonly name: string;
    readonly reason: string;
    readonly signature: InputShape[] | null;
    constructor(row: Item) {
        design();
    }
}

export class Reference {
    readonly module: string | null;
    readonly name: string;
    readonly id: string;
    readonly exported: boolean;
    constructor(module: string | null, name: string, id: string, exported: boolean) {
        design();
    }
}

export class Forward {
    readonly name: string;
    readonly module: string;
    readonly target: string;
    readonly exported: boolean;
    local: boolean;

    readonly exposed: string;
    constructor(name: string, path: string, exported: boolean, exposed: string) {
        design();
    }
}

export class Crate implements Copy {
    readonly name: string;
    readonly version: string;
    readonly checksum: string;

    constructor(name: string, version: string, checksum: string) {
        design();
    }
}

export class Library {
    nativeFile: boolean;
    standards: Map<string, string>;
    crate: Crate | null;
    references: Reference[];
    redirect: string;
    forwards: Forward[];
    error: string;
    code: string;
    instance: string;
    module: string;
    content: string;
    items: Item[];
    omissions: Omission[];

    constructor(module: string) {
        design();
    }

    add(this: mut<Library>, item: owned<Item>): void {
        design();
    }
}
