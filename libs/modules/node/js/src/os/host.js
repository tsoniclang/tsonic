import { constants, networkInterfaces } from "os";

function constantEntries(source) {
    const entries = [];
    for (const name of Object.keys(source)) {
        entries.push({ name: name, value: source[name] });
    }
    return entries;
}

export function constantsSnapshot() {
    return {
        signals: constantEntries(constants.signals),
        errno: constantEntries(constants.errno),
        priority: constantEntries(constants.priority),
    };
}

export function networkInterfacesSnapshot() {
    const interfaces = networkInterfaces();
    const entries = [];
    for (const name of Object.keys(interfaces).sort()) {
        const addresses = [];
        for (const address of interfaces[name]) {
            addresses.push({
                address: address.address,
                netmask: address.netmask,
                family: address.family,
                mac: address.mac,
                internal: address.internal,
                scopeId: address.scopeid ?? null,
            });
        }
        entries.push({ name: name, addresses: addresses });
    }
    return entries;
}
