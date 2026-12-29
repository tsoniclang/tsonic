import type { ImplicitlyCopyable } from "@platform/core";
import { SuppliedLinks } from "./library.js";

// Where the output runs: on the main thread or in a worker.
class Profile implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Profile): boolean {
        return this.label === other.label;
    }
}

export type { Profile };

export const profileMain = new Profile("Node");
export const profileWorker = new Profile("NodeWorker");

export class JavaScriptOptions {
    links: SuppliedLinks;
    readonly profile: Profile;
    test: boolean;

    constructor(profile: Profile) {
        this.links = new SuppliedLinks();
        this.profile = profile;
        this.test = false;
    }
}
