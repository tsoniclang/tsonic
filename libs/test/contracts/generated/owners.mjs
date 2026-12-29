// Run the same four bodies with independently released handles for every seed.
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = process.env.TSONIC_ROOT ?? resolve(import.meta.dirname, "../../../../compilers/shared");
const shared = file => import(pathToFileURL(join(root, "test/cases/generated/forms", file)));
const { compareForms } = await shared("programs.mjs");
const { sequences } = await shared("values.mjs");

function handles(name) {
    const copied = {};
    for (const [type, value] of [
        ["Loud", "new Loud()"],
        ["Nest", "new Nest()"],
        ["Circle", "new Circle(2)"],
        ["Bad[]", "[new Bad(), new Bad(), new Bad()]"],
    ]) {
        copied[`Owner<${type}>`] = `new Owner<${type}>(${value})`;
    }
    return {
        source: `import { ${name} as Owner } from "common:${name.toLowerCase()}";
class MakerView<T> {
    f: () => origins<T, never>;
    constructor(f: owned<() => origins<T, never>>) { this.f = move(f); }
}
function produce<T>(maker: Owner<MakerView<T>>): origins<T, never> { return maker.value.f(); }
type Held = Owner<Bad>;
function holdValue(): Held { const first = new Owner<Bad>(new Bad()); return first.clone(); }`,
        copied,
        invoke: "mk.value.f()",
    };
}

export async function independentOwners(compiler, size, options, fixture = sequences) {
    const counts = new Map();
    for (const name of ["Arc", "Rc"]) {
        const inputs = { ...fixture, handles: handles(name) };
        counts.set(name, await compareForms(compiler, size, options, inputs));
    }
    return counts;
}
