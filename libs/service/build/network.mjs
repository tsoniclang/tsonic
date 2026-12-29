// Add these roots to the Rust project. Only the package builder uses the other fields.
export function network({ resolution = false, sockets = false }) {
    if (!resolution && !sockets) {
        throw Error("Choose resolution, sockets or both");
    }
    const roots = {};
    const sources = { "network/types": "src/network/types.ts", "bridge/values": "src/bridge/values.ts" };
    const readers = {};
    const internal = ["bridge/values"];
    if (resolution) {
        roots["src/network/address.ts"] = ["scopeIndex"];
        roots["src/bridge/address.ts"] = ["resolveHost", "resolveService"];
        sources["network/address"] = "consumer/network/address.ts";
        readers["network/address"] = "bridge/scope";
        internal.push("bridge/scope", "bridge/address");
    }
    if (sockets) {
        roots["src/network/socket.ts"] = ["open", "listen", "accept", "finishConnect", "halfClose", "bufferSize"];
        roots["src/bridge/socket.ts"] = ["bind", "connect", "datagramPeer", "name", "receive", "send"];
        roots["src/bridge/options.ts"] = [
            "reuse",
            "ipv6Only",
            "resetOnClose",
            "noDelay",
            "keepAlive",
            "bufferSize",
            "timeToLive",
            "broadcast",
            "multicastLoopback",
            "membership",
        ];
        sources["network/socket"] = "consumer/network/socket.ts";
        readers["network/socket"] = "bridge/direct";
        internal.push("bridge/direct", "bridge/socket", "bridge/options");
    }
    return { roots, sources, readers, internal };
}
