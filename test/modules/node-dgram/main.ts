import { createSocket } from "node:dgram";

export async function main(): Task<void> {
    const socket = createSocket("udp4");
    socket.unref();
    socket.ref();
    await socket.close();
}
