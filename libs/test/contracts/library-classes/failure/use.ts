function rethrow(): never {
    try {
        throw new Error("original");
    } catch (e) {
        if (e.message !== "original") {
            throw new Error("Changed on first delivery");
        }
        throw move(e);
    }
}

export function main(): void {
    try {
        rethrow();
    } catch (e) {
        if (e.message !== "original" || e.message !== "original") {
            throw new Error("Changed on rethrow");
        }
    }
}
