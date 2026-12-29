// The checked native name and source identify a function of the project.
export function link(api, options, sites, providers) {
    for (const { id, source, name } of sites) {
        const found = providers.filter(row => row.source === source && row.symbol === name);
        if (found.length !== 1) {
            throw new Error("Expected one project link for " + id + ", found " + found.length);
        }
        const { specifier, symbol } = found[0];
        api.linkFunction(options, id, "native", specifier, "named", symbol);
    }
}
