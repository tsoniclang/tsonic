import { readFileSync, readdirSync } from "node:fs";

import { requiredPlatforms } from "../../architecture/demand.mjs";

const root = new URL("../../../common/contracts/", import.meta.url);

function compact(type) {
    return type.replaceAll(" ", "").split("|").sort().join("|");
}

function agrees(shape, text) {
    if (compact(shape.label) === compact(text)) {
        return true;
    }
    if (shape.aliases?.some(alias => alias.name === text)) {
        return true;
    }
    if (shape.family !== "union") {
        return false;
    }
    const parts = text.split("|").map(word => word.trim());
    return (
        parts.length === shape.parts.length && shape.parts.every(item => parts.some(part => agrees(item.shape, part)))
    );
}

export function compareService(result) {
    const errors = [...result.issues];
    const found = new Map(result.operations.map(item => [item.key, item]));
    for (const file of readdirSync(root, { recursive: true }).sort()) {
        if (!file.endsWith(".json")) {
            continue;
        }
        const rows = JSON.parse(readFileSync(new URL(file, root), "utf8"));
        for (const [name, contract] of Object.entries(rows)) {
            const key = file.slice(0, -5).replaceAll("/", ".") + "." + name;
            if (!requiredPlatforms(contract).includes("platform-rust")) {
                continue;
            }
            if (
                contract.owner === "executor" ||
                contract.typeParameters?.length ||
                contract.inputs.some(part => part.escapes)
            ) {
                continue;
            }
            const item = found.get(key);
            if (!item) {
                errors.push(key + " missing supplier");
                continue;
            }
            found.delete(key);
            if (!agrees(item.shape, contract.result)) {
                errors.push(key + " wrong result");
            }
            if (item.fails && !contract.fails) {
                errors.push(key + " unexpected failure");
            }
            if (item.inputs.length !== contract.inputs.length) {
                errors.push(key + " input count");
            }
            for (const [i, input] of item.inputs.entries()) {
                const wanted = contract.inputs[i];
                if (!wanted || wanted.mode !== input.mode || !agrees(input.shape, wanted.type)) {
                    errors.push(key + " incompatible input " + i);
                }
                if (input.mode === "mut" && wanted?.writes?.join(",") !== "contents,none") {
                    errors.push(key + " no verified write commitment at " + i);
                }
            }
        }
    }
    for (const key of found.keys()) {
        errors.push(key + " extraneous supplier");
    }
    return errors;
}
