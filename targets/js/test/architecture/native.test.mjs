import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const helper = new URL("../test/architecture/native-files.mjs", import.meta.resolve("@tsonic/host/build"));
const { checkNativeFiles } = await import(helper);
const approved = [];
const remaining = [
    ["command/reader.mojo", 126, "442c967ee2fa91164ec332becc190c90437ecf12e46dadbadeafc7ff28a94d0a"],
    ["test/support/magnitude.c", 26, "9f21ec7df7310ac8c9c8a56659391575c36b9557b3d735f8aac05143e5031ea7"],
];

test("native files require core approval", () => checkNativeFiles(root, approved, remaining));
