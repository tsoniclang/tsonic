// Run the same four bodies with independently released handles for every seed.
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = process.env.TSONIC_ROOT ?? resolve(import.meta.dirname, "../../../../tsonic");
const shared = file => import(pathToFileURL(join(root, "test/cases/generated/forms", file)));
const { compareForms } = await shared("programs.mjs");
const { sequences } = await shared("values.mjs");

function handles(name) {
    const copied = {};
    for (const [type, value] of [
        ["Loud", "new Loud(log)"], ["Nest", "new Nest(log)"], ["Circle", "new Circle(log, 2)"],
        ["Bad[]", "[new Bad(log), new Bad(log), new Bad(log)]"],
    ]) copied[`Owner<${type}>`] = `new Owner<${type}>(${value})`;
    return {
        source: `import { ${name} as Owner } from "common:${name.toLowerCase()}";
type MakerView<T> = Owner<Maker<T>>;
type Held = Owner<Bad>;
function holdValue(log: Logs): Held { return new Owner<Bad>(new Bad(log)); }`,
        copied, keep: "mk.clone()", invoke: "mk.value.f(log)",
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
