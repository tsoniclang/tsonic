import { design } from "../design.js";

export class MojoPackage {
    readonly name: string;
    readonly path: string;

    constructor(name: string, path: string) {
        design();
    }
}

export function packageName(specifier: string): string {
    design();
}

export function find(specifier: string, folders: string[]): MojoPackage | null {
    design();
}

export class Installation {
    constructor(folder: string, inputs: mut<string[]>) {
        design();
    }

    version(name: string): string {
        design();
    }
}
