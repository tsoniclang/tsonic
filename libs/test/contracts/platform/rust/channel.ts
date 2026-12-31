import { channelPair } from "platform:worker_threads/native";
import { acquire, descriptor, close } from "platform:bridge/io";
import { sendHandles, receiveHandles } from "platform:bridge/rights";

export function main(): void {
    const pair = channelPair();
    try {
        const left = acquire(pair[0]);
        const right = acquire(pair[1]);
        const bytes: uint8[] = [2, 3, 5];
        const handles: int32[] = [];
        let result: uint8[] = [0, 0, 0, 11];
        if (receiveHandles(descriptor(right), result.slice(0)) !== null) {
            throw new Error("empty channel");
        }
        const sent = sendHandles(descriptor(left), bytes, handles);
        if (sent === null || sent !== 3) {
            throw new Error("sent byte count");
        }
        const packet = receiveHandles(descriptor(right), result.slice(0));
        if (packet === null || packet.used !== 0 || packet.count !== 3 || packet.handles[0] !== -1) {
            throw new Error("received metadata");
        }
        if (result[0] !== 2 || result[1] !== 3 || result[2] !== 5 || result[3] !== 11) {
            throw new Error("data");
        }
    } finally {
        try {
            close(pair[0]);
        } finally {
            close(pair[1]);
        }
    }
}
