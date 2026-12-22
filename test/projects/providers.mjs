// Contracts and providers as their JSON files have them, in the form of a project.

export function contractOf(instance, { source, revision, text, operations }) {
    return {
        instance, module: source, revision, text,
        operations: operations.map(({ start, failure, affinity, reentrant, obligation, parameters }) => ({
            start, mayFail: failure === "MayFail", independent: affinity === "Independent", reentrant, obligation: obligation ?? undefined,
            parameters: parameters.map(row => ({ normal: row.normalWrite, failure: row.failureWrite, retained: row.retained,
                callback: row.callback, condition: row.condition, obligation: row.obligation })),
        })),
    };
}

export function providerOf({ source, start, revision, specifier, symbol, convention, evidence }) {
    return { source, start, revision, specifier, symbol, locations: convention === "Locations", evidence };
}

// The providers of a module whose functions have the names of their declarations. `specifier` names the file with them.
export function providersFor({ source, revision, text, operations }, specifier, evidence) {
    return operations.map(({ start }) => {
        const declaration = text.slice(start, text.indexOf("\n", start));
        const symbol = /function (\w+)/.exec(declaration)[1];
        return { source, start, revision, specifier, symbol, locations: declaration.includes("mut<"), evidence };
    });
}
