import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import { scalarAt, unitLength } from "@platform/strings";
import { hashPair } from "@platform/words";
import { IdList } from "@base/identity/list";
import { text } from "../emit/frame/expression.js";
import { identityModule, identityName } from "../layout/constant.js";
import { concat, decimal } from "../platform/format.js";
import { printModule } from "../printer/module.js";
import { filePath } from "../selection/qualification.js";
import { Binding } from "../tree/binding.js";
import { intrinsicStaticString } from "../tree/intrinsic.js";
import { ConstantItem, Import } from "../tree/item.js";
import { Tree } from "../tree/tree.js";
import { Type } from "../tree/type.js";

// A generated file of the output. The runtime files are copied by the caller.
export class MojoFile implements ImplicitlyCopyable {
    readonly path: string;
    readonly text: string;

    constructor(path: string, text: string) {
        this.path = path;
        this.text = text;
    }
}

// One process namespace for the generated files. The declaration itself
// is excluded from the ordered, length-delimited input.
class ProgramKey {
    private first: uint32;
    private second: uint32;

    constructor() {
        this.first = 0x811c9dc5;
        this.second = 0x9e3779b9;
    }

    private word(this: mut<ProgramKey>, value: uint32): void {
        this.first = hashPair(this.first, value);
        this.second = hashPair(value, this.second);
    }

    add(this: mut<ProgramKey>, part: string): void {
        const count = unitLength(part);
        this.word(count);
        let offset: uint32 = 0;
        while (offset < count) {
            const code = scalarAt(part, offset);
            if (code === null) {
                throw new Error("Unpaired surrogate in a generated file");
            }
            this.word(code);
            offset += 1;
            if (code > 0xffff) {
                offset += 1;
            }
        }
    }

    prefix(): string {
        const pair = concat(decimal(this.first), concat(".", decimal(this.second)));
        return concat("tsonic.", concat(pair, "."));
    }
}

export function needsIdentity(tree: Tree): boolean {
    for (let i: uint32 = 0; i < tree.items.count(); i += 1) {
        const item = tree.items.row(i);
        if (is<Import>(item) && item.module === identityModule) {
            return true;
        }
    }
    return false;
}

export function identityFile(files: List<MojoFile>): MojoFile {
    let key = new ProgramKey();
    for (let i: uint32 = 0; i < rowCount(files); i += 1) {
        const file = rowAt(files, i);
        key.add(file.path);
        key.add(file.text);
    }
    let tree = new Tree();
    const binding = tree.bindings.add(new Binding(identityName));
    const empty = tree.types.run(new IdList<Type>());
    const type = tree.types.add(new Type(intrinsicStaticString, empty));
    const value = text(tree, key.prefix());
    tree.items.add(new ConstantItem(binding, type, value));
    return new MojoFile(filePath(identityModule), printModule(tree));
}
