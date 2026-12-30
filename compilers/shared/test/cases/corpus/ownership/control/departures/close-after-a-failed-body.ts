function* rows(): Sequence<int32> {
    try {
        yield 1;
    } finally {
        throw new Error("closing");
    }
}

function thrown(): void {
    for (const row of rows()) {
        throw new Error("body");
    }
}

function returned(): int32 {
    for (const row of rows()) {
        return row;
    }
    return 0;
}

export function main(): void {
    let seen = "";
    try {
        thrown();
    } catch (error) {
        seen += error.message;
    }
    try {
        returned();
    } catch (error) {
        seen += error.message;
    }
    if (seen !== "closingclosing") throw new Error("wrong error: " + seen);
}
