import { begin, ports, reapChild, retireChild, type Request } from "common:child_process/bridge";
import { waitReady, close } from "platform:bridge/io";

export function main(): void {
    const plan: Request = {
        file: "/bin/sh",
        args: ["-c", "exit 7"],
        cwd: null,
        path: "/bin",
        environment: [],
        stdin: "ignore",
        stdout: "ignore",
        stderr: "ignore",
        detached: false,
        channel: null,
    };
    const handle = begin(move(plan));
    try {
        const child = ports(handle);
        try {
            if (child.pid < 1 || child.input !== null || child.output !== null || child.error !== null) {
                throw new Error("ignored streams");
            }
            const ready = waitReady([child.exit], [false], 10000);
            if (ready.len() !== 1 || ready[0] !== 0 || reapChild(handle) !== 7) {
                throw new Error("child exit");
            }
        } finally {
            close(child.exit);
        }
    } finally {
        retireChild(move(handle));
    }
}
