import type { Id } from "@base/identity/id";
import { appendRow, createList, type List } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import type { ModuleId } from "@source/project";
import type { ImplicitlyCopyable, mut } from "@platform/core";
import { SuppliedLinks } from "./library.js";

// Where the output runs: on the main thread or in a worker.
class Profile implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: Profile): boolean { return this.label === other.label; }
}

export type { Profile };

export const profileMain = new Profile("Node");
export const profileWorker = new Profile("NodeWorker");

// The function that a root exports under this name. There must be exactly one.
export class ExportName implements ImplicitlyCopyable {
    readonly root: ModuleId;
    readonly name: string;

    constructor(root: ModuleId, name: string) {
        this.root = root;
        this.name = name;
    }
}

// An entry selects one of several functions that have the same exported name.
export type ExportChoice = ExportName | Id<Entry>;

// What the caller selects. For an application the list of exports is empty.
export class JavaScriptOptions {
    exports: List<ExportChoice>;
    links: SuppliedLinks;
    readonly profile: Profile;
    test: boolean;

    constructor(profile: Profile) {
        this.exports = createList<ExportChoice>();
        this.links = new SuppliedLinks();
        this.profile = profile;
        this.test = false;
    }

    select(this: mut<JavaScriptOptions>, choice: ExportChoice): void { appendRow(this.exports, choice); }
}
