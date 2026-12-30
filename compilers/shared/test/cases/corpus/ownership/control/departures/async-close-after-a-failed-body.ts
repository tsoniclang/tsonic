async function* rows(): AsyncSequence<int32> {
    try {
        yield 1;
    } finally {
        throw new Error("closing");
    }
}

async function failing(): Task<int32> {
    throw new Error("awaited");
}

async function thrown(): Task<void> {
    for await (const row of rows()) {
        throw new Error("body");
    }
}

async function rejected(): Task<void> {
    for await (const row of rows()) {
        await failing();
    }
}

async function returned(): Task<int32> {
    for await (const row of rows()) {
        return row;
    }
    return 0;
}

export async function main(): Task<void> {
    let seen = "";
    try {
        await thrown();
    } catch (error) {
        seen += error.message;
    }
    try {
        await rejected();
    } catch (error) {
        seen += error.message;
    }
    try {
        await returned();
    } catch (error) {
        seen += error.message;
    }
    if (seen !== "closingclosingclosing") throw new Error("wrong error: " + seen);
}
