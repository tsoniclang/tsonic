import { compareTrees } from "./compare.mjs";
import { generate } from "./generate.mjs";
import { history } from "./history.mjs";
import { read, models, snapshot } from "./verify.mjs";

function options(args) {
    const components = [];
    let moving = false,
        range,
        dry = false;
    while (args.length) {
        const flag = args.shift();
        if (flag === "--check") {
            dry = true;
        } else if (flag === "--moving") {
            moving = true;
        } else if (flag === "--range" && args.length) {
            range = args.shift();
        } else if (flag === "--component" && args.length >= 3) {
            const [name, source, design] = args.splice(0, 3);
            if (!/^[\w-]+$/.test(name) || components.some(c => c.name === name)) {
                throw Error("Invalid or duplicate component " + name);
            }
            components.push({ name, source, design });
        } else {
            throw Error("Expected --component NAME SOURCE DESIGN, --moving or --range BASE..HEAD");
        }
    }
    if (!components.length) {
        components.push({ name: "shared", source: "compilers/shared/src", design: "compilers/shared/design/lld" });
    }
    return { components, range, moving, dry };
}

async function run(command, args) {
    const { components, range, moving, dry } = options(args);
    if (command === "generate" && dry && !range && !moving) {
        for (const { name, design, source } of models(components.map(read))) {
            const errors = compareTrees(design, source).filter(f => f.rule === 2 || f.rule === 3);
            if (!design.parsed.has("design.ts")) {
                errors.push({ file: "design.ts", line: 1, declaration: "design", problem: "missing stub" });
            }
            for (const f of errors) {
                console.error(name + "/" + f.file + ":" + f.line, f.declaration, f.problem);
                process.exitCode = 1;
            }
            console.log(name, errors.length, "signature or file differences");
        }
        return;
    }
    if (command === "generate" && !range && !moving) {
        for (const { source, design } of components) {
            console.log(design, (await generate(source, design)).length, "created");
        }
        return;
    }
    if (command !== "check" || dry) {
        throw Error("Expected generate or check");
    }
    const { findings, counts } = range
        ? await history(components, range, moving)
        : await snapshot(models(components.map(read)), moving);
    for (const { file, count, component } of counts) {
        console.log(component + "/" + file, count, "missing texts");
    }
    let errors = 0;
    for (const f of findings) {
        if (!f.hint) {
            errors++;
        }
        const location = f.component + "/" + f.file + ":" + f.line;
        console.error(
            [f.commit, location, f.declaration, f.hint ? "hint" : "rule " + f.rule, f.problem]
                .filter(Boolean)
                .join(" "),
        );
    }
    console.log(
        errors,
        "errors,",
        findings.length - errors,
        "hints,",
        counts.reduce((n, c) => n + c.count, 0),
        "missing texts",
    );
    if (errors) {
        process.exitCode = 1;
    }
}

try {
    await run(process.argv[2], process.argv.slice(3));
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
