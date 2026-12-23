// Named functions and providers as the files of 0.2.0 have them, in the form of a project.
import { namedOf } from "../../bootstrap/statements.mjs";

// The fields of a module whose functions have no body: their names with facts, and the text for which these were written.
export function namesOf({ source, text, operations }) {
    const rows = operations.map(({ start, failure, affinity, reentrant, obligation, parameters }) => ({
        start, mayFail: failure === "MayFail", independent: affinity === "Independent", reentrant, obligation,
        parameters: parameters.map(row => ({ normal: row.normalWrite, failure: row.failureWrite, retained: row.retained,
            callback: row.callback, condition: row.condition, obligation: row.obligation })),
    }));
    return { said: text, named: namedOf(source + "#", text, rows) };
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
