import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import { SuppliedLinks } from "./library.js";

class Profile implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Profile): boolean {
        design();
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
        design();
    }
}
