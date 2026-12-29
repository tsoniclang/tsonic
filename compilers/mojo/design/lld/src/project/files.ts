import { design } from "../../design.js";
import { type ImplicitlyCopyable } from "@platform/core";
import { type List } from "@platform/list";
import { text } from "../emit/frame/expression.js";
import { Tree } from "../tree/tree.js";

export class MojoFile implements ImplicitlyCopyable {
    readonly path: string;
    readonly text: string;

    constructor(path: string, text: string) {
        design();
    }
}

export function needsIdentity(tree: Tree): boolean {
    design();
}

export function identityFile(files: List<MojoFile>): MojoFile {
    design();
}
