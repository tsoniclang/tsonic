import { generate } from "./generate.mjs";
const [command, ...args] = process.argv.slice(2);
const components = [];
while (args.length) {
    const [flag, name, source, design] = args.splice(0, 4);
    if (flag !== "--component" || !design) {
        throw Error("Expected --component NAME SOURCE DESIGN");
    }
    components.push({ name, source, design });
}
if (!components.length) {
    components.push({ name: "shared", source: "compilers/shared/src", design: "compilers/shared/design/src" });
}
if (command === "generate") {
    for (const { source, design } of components) {
        console.log(design, (await generate(source, design)).length, "created");
    }
} else {
    throw Error("Expected generate");
}
