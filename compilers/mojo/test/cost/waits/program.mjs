import { readFileSync } from "node:fs";
import { installed } from "../../command/installed.mjs";

function sample([name, [count], , turns], hand, rounds) {
    const label = hand ? "hand" : "ours";
    const pending = name === "bodyWaiting" || name === "asyncWaiting";
    let call = name + "(count)";
    if (hand) {
        call = pending ? "await periodic(count, " + (name === "asyncWaiting") + ")" : "hand_" + call;
    } else if (pending || name === "asyncReady" || name === "nested") {
        call = "await " + call;
    }
    const expected = turns === undefined ? -1 : name === "repeated" ? 4166633334 : 3333266667;
    return `{
        let sample = new Sample();
        for (let i: int32 = 0; i < ${rounds}; i += 1) {
            const count = given(${count});
            sample.begin();
            const answer = ${call};
            sample.finish(${name === "nested" ? "int64(answer)" : "answer"}, ${expected}, ${turns ?? 0});
        }
        sample.show("${name} ${label}");
    }`;
}

function handDeclaration(name) {
    return `attr(native({ binds: native_${name}, fails: false, thread: "program", requires: "nothing" }));
declare function hand_${name}(count: int32): ${name === "nested" ? "int32" : "int64"};`;
}

export async function waitProgram(shared, functions, rounds, options) {
    const names = functions.map(([name]) => name);
    const direct = names.filter(name => name !== "asyncWaiting" && name !== "bodyWaiting");
    const bindings = direct.map(name => name + " as native_" + name);
    const read = name => readFileSync(new URL(name, import.meta.url), "utf8");
    const main = `import { attr, native } from "lang:attributes";
import { Sample, given, periodic } from "./sample";
import { ${names.join(", ")} } from "./waits";
import { ${bindings.join(", ")} } from "./hand.mojo";
${direct.map(handDeclaration).join("\n")}

export async function main(): Task<void> {
    ${functions.flatMap(row => [sample(row, false, rounds), sample(row, true, rounds)]).join("\n    ")}
}`;
    return installed(
        "waiting-cost",
        {
            "main.ts": main,
            "waits.ts": shared,
            "clock.ts": read("clock.ts"),
            "clock_turn.mojo": read("clock_turn.mojo"),
            "sample.ts": read("sample.ts"),
            "hand.mojo": read("hand.mojo"),
            "__init__.mojo": "",
        },
        options,
    );
}
