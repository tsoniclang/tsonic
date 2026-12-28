import { StackTrace } from "System.Diagnostics";

export function stack(): string[] {
    const trace = new StackTrace(1, true);
    const frames: string[] = [];
    for (let i: int32 = 0; i < trace.FrameCount(); i += 1) {
        const frame = trace.GetFrame(i);
        if (frame === null) continue;
        const method = frame.GetMethod();
        if (method === null) continue;
        const owner = method.DeclaringType();
        const typeName = owner === null ? null : owner.FullName();
        const name = method.Name();
        let text = typeName === null ? name : typeName + "." + name;
        const path = frame.GetFileName();
        if (path !== null) {
            text += " " + path;
            const line = frame.GetFileLineNumber();
            if (line > 0) text += `:${line}`;
        }
        frames.add(text.replaceAll("\r", " ").replaceAll("\n", " "));
    }
    return move(frames);
}
