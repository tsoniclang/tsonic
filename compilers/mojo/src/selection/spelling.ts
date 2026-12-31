import { pascalCase, snakeCase } from "@base/text/name-style";
import type { ImplicitlyCopyable } from "@platform/core";
import type { uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { scalarAt, unitLength } from "@platform/strings";
import { unitWidth } from "@platform/text";
import { appendScalar, appendText, createText, finishText } from "@platform/unicode";
import type { Suggestion } from "@program/targets/selection/suggestions";

export function valueName(names: Suggestion, position: uint32): string {
    const authored = names.authored(position);
    if (authored !== null) {
        return authored;
    }
    const words = names.words(position);
    let text = createText();
    for (let i: uint32 = 0; i < rowCount(words); i += 1) {
        if (i !== 0) {
            appendText(text, "_");
        }
        appendText(text, rowAt(words, i));
    }
    return finishText(text);
}

export function typeName(authored: string, generated: string): string {
    if (authored === generated) {
        return authored;
    }
    let text = createText();
    appendText(text, authored);
    let start = true;
    let offset = unitLength(authored);
    while (true) {
        const scalar = scalarAt(generated, offset);
        if (scalar === null) {
            break;
        }
        offset += unitWidth(scalar);
        if (scalar === 95) {
            start = true;
        } else {
            appendScalar(text, start && scalar >= 97 && scalar <= 122 ? scalar - 32 : scalar);
            start = false;
        }
    }
    return finishText(text);
}

export function initialSuffix(names: Suggestion): uint32 {
    return names.authored(0) === null ? 1 : 2;
}

// Only the output names pass through here. Data and link names keep their spelling.
export class Spelling implements ImplicitlyCopyable {
    readonly enabled: boolean;
    constructor(enabled: boolean) {
        this.enabled = enabled;
    }

    value(text: string): string {
        return this.enabled ? snakeCase(text) : text;
    }

    type(text: string): string {
        return this.enabled ? pascalCase(text) : text;
    }

    routine(text: string): string {
        const value = this.value(text);
        return value === "main" ? "main_entry" : value;
    }
}
