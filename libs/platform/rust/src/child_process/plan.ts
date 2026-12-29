import { Endpoint, Lease, acquire, descriptor } from "../io";

type WithChannel<T> = {
    file: string;
    args: string[];
    cwd: string | null;
    path: string;
    environment: string[] | null;
    stdin: string;
    stdout: string;
    stderr: string;
    detached: boolean;
    channel: T | null;
};

export type Plan = WithChannel<Endpoint>;
export type Request = WithChannel<int32>;

export function channelLease(plan: Plan): Lease | null {
    const channel = plan.channel;
    if (channel === null) {
        return null;
    }
    return acquire(channel);
}

export function request(plan: owned<Plan>, lease: Lease | null): Request {
    const channel: int32 | null = lease === null ? null : descriptor(lease);
    const { file, args, cwd, path, environment, stdin, stdout, stderr, detached } = move(plan);
    return {
        file,
        args: move(args),
        cwd,
        path,
        environment: move(environment),
        stdin,
        stdout,
        stderr,
        detached,
        channel,
    };
}
