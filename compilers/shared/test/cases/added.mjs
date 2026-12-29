import { isDeepStrictEqual } from "node:util";
import { posix } from "node:path";
import { readerModules } from "./read.mjs";

// A module with a text that writes a type and uses a bound. Its code comes after the checks of the whole project.
const moduleText = text => `import { int32 } from "lang:numbers";
import { move, owned } from "lang:ownership";
import { Copy } from "lang:capabilities";
import { code } from "lang:comptime";
import { FunctionAst, TypeAst, TypeReference } from "added-reader";
class Held<T extends Copy> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
export function withAText(): int32 {
    return code<(x: int32) => int32>({ text: ${JSON.stringify(text)}, types: [] })(2);
}
`;
export const right = "x => { const held = new Held<{ n: int32 }>({ n: x }); return held.item.n; }";
export const wrong = "x => { const held = new Held<{ n: int32 }>({ n: x }); return held.item.m; }";
export const added = "with-a-text";
const line = `\nimport { withAText } from "./${added}.ts";\n`;

const rootOf = ({ modules, roots: [[instance, module]] }) =>
    modules.find(row => row.instance === instance && row.module === module);

// The project with this module, which its first root imports at its end. A root that is no text stays as it is.
export function withText(project, text = right) {
    const root = rootOf(project);
    if (!root || root.text === null) {
        return project;
    }
    const long = root.text + line,
        own = moduleText(text),
        logical = posix.join(posix.dirname(root.logical), added + ".ts");
    const changed = { ...root, text: long, bytes: Buffer.from(long) };
    const other = {
        instance: root.instance,
        module: added,
        logical,
        path: posix.join(posix.dirname(root.path), added + ".ts"),
        form: false,
        text: own,
        bytes: Buffer.from(own),
    };
    const modules = project.modules.map(row => (row === root ? changed : row));
    if (!modules.some(row => row.instance === "reader" && row.module === "expose.ts")) {
        modules.push(...readerModules());
    }
    modules.push(other);
    const maps = [...project.maps, [root.instance, "added-reader", ["reader", "expose.ts"]]];
    return { ...project, modules, maps };
}

// What stands at the end of the root, as without the line.
function placed(project, outcome) {
    const root = rootOf(project);
    if (!outcome.refused || typeof root?.text !== "string") {
        return outcome;
    }
    const within = at => Math.min(at, root.text.length);
    const back = place =>
        isDeepStrictEqual(place.module, [root.instance, root.module])
            ? { ...place, start: within(place.start), end: within(place.end) }
            : place;
    return { refused: outcome.refused.map(row => ({ ...back(row), related: row.related.map(back) })) };
}

// The compiler with the text in each project.
export const addedTo = compiler => ({
    check: project => placed(project, compiler.check(withText(project))),
    prepare(project) {
        const { outcome, program } = compiler.prepare(withText(project));
        return { outcome: placed(project, outcome), program };
    },
    emit: compiler.emit,
    call: compiler.call,
});

// The module counts in every limit. A project that is not valid, or that the grammar refuses, has no text that is read.
export const takes = ({ limits, cuts, limited, invalid, refused = [] }) =>
    !limits && !cuts && !limited && !invalid && !refused.some(row => row.code.startsWith("SYN"));
