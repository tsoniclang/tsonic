export { nativeSignal, nativeWait, nativeWake, NativeSignal } from "platform:events/wake";

// One operation owns one wait. The loop always resumes it on this thread.
