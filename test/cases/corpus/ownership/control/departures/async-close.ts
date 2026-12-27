async function* stream(): AsyncSequence<int32> {
    try {
        try {
            yield 1;
        } finally {
            throw new Error("cleanup");
        }
    } catch (error) {
        return;
    }
}

export async function main(): Task<void> {
    let item: int32 = 0;
    try {
        for await (const value of stream()) {
            item = value;
            break;
        }
    } catch (error) {
        if (item === 1 && error.message === "cleanup") return;
        throw new Error("unexpected failure or item");
    }
    if (item !== 1) throw new Error("missing first item");
    throw new Error("close error lost");
}