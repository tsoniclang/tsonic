import type { ImplicitlyCopyable } from "../platform/core.js";

class StandardModule implements ImplicitlyCopyable {
    readonly specifier: string;

    constructor(specifier: string) { this.specifier = specifier; }
    same(other: StandardModule): boolean { return this.specifier === other.specifier; }
}

export type { StandardModule };

export const coreModule = new StandardModule("tsonic/core");
export const collectionsModule = new StandardModule("tsonic/collections");
export const resourcesModule = new StandardModule("tsonic/resources");

export function standardModule(specifier: string): StandardModule | null {
    if (specifier === coreModule.specifier) return coreModule;
    if (specifier === collectionsModule.specifier) return collectionsModule;
    if (specifier === resourcesModule.specifier) return resourcesModule;
    return null;
}
