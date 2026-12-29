import { Error, type mut, type uint32 } from "@platform/core";
import type { Tree } from "../tree/tree.js";
import type { Routine } from "../tree/routine.js";
import { binding } from "./names.js";
import { sequence } from "./statement.js";
import { printType } from "./types.js";
import type { Writer } from "./writer.js";

// The inputs are evaluated once at Call. The same body tree supplies its
// ordinary future and its direct method. Only the two gates change spelling.
export function walker(out: mut<Writer>, tree: Tree, row: Routine): void {
    const item = row.result.inner;
    if (item === null) {
        throw new Error("Missing item of a direct traversal");
    }
    out.line();
    out.text("#[allow(non_camel_case_types)] pub(crate) struct Walk_");
    out.text(row.item.worker);
    out.text("(");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        out.text("pub(crate) ");
        printType(out, tree, tree.parameters.at(tree.parameters.item(row.inputs, i)).type);
        out.text(", ");
    }
    out.text(");");
    out.line();
    out.text("impl tsonic_runtime::sequence::Walk for Walk_");
    out.text(row.item.worker);
    out.text(" {");
    out.depth += 1;
    out.line();
    out.text("type Item = ");
    printType(out, tree, tree.types.at(item));
    out.text(";");
    out.line();
    out.text("#[inline(always)]");
    out.line();
    out.text(
        "fn run(self, opened: bool, each: &mut (impl tsonic_runtime::sequence::Round<Self::Item> + ?Sized)) -> tsonic_runtime::task::Delivery<()> {",
    );
    out.depth += 1;
    out.line();
    out.text("let Self(");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const name = tree.parameters.at(tree.parameters.item(row.inputs, i)).name;
        if (tree.mutable(name)) {
            out.text("mut ");
        }
        out.text(binding(tree, name));
        out.text(", ");
    }
    out.text(") = self;");
    out.line();
    out.direct = true;
    sequence(out, tree, row.body);
    out.direct = false;
    out.depth -= 2;
    out.text("} }");
}
