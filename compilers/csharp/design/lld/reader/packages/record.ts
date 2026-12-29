import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import { type Project } from "./sdk";

export class Reference implements ImplicitlyCopyable {
    readonly path: string;
    readonly origin: string;
    readonly role: string;
    constructor(path: string, origin: string, role: string) {
        design();
    }
}

export class Inputs {
    files: Reference[];
    projects: Map<string, string>;
    readonly project: string;
    readonly manifest: string;
    readonly trusted: uint32;
    constructor(sdk: Project, project: string) {
        design();
    }
    missing(path: string): string {
        design();
    }
}
