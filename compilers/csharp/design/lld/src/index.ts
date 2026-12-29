import { design } from "../design.js";
import type { ClassLayout } from "@core/storage/layout";
import type { External } from "@program/rows/boundary";
import type { Assembly, Program } from "@program/rows/program";
import { CSharpEmission } from "./project/emission.js";
import { CSharpOptions } from "./selection/options.js";

export function createOptions(): CSharpOptions {
    design();
}

export function selectEntry(options: mut<CSharpOptions>, entry: uint32): void {
    design();
}

export function selectNamed(options: mut<CSharpOptions>, root: uint32, name: string): void {
    design();
}

/** [lld] Select once against the owning assembly. Propagate the located issue before any source is emitted. */
export function emitCSharp(assembly: mut<Assembly>, options: owned<CSharpOptions>): CSharpEmission {
    design();
}

export class ExternalSite {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly name: string;
    readonly constructs: boolean;
    readonly declaringClass: string | null;

    constructor(program: Program, external: External) {
        design();
    }
}

export function externals(program: Program): ExternalSite[] {
    design();
}

export class ExternalType {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly name: string;

    constructor(program: Program, id: string, layout: ClassLayout) {
        design();
    }
}

export function externalTypes(program: Program): ExternalType[] {
    design();
}

export function supplySourceClass(options: mut<CSharpOptions>, key: string, name: string): void {
    design();
}

export function supplySerialSource(
    program: Program,
    options: mut<CSharpOptions>,
    key: string,
    owner: string,
    member: string,
): void {
    design();
}
