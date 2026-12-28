import { Blob, FormData, Response, console } from "js:globals";

export async function main(): Task<void> {
    let form = new FormData();
    const data = new Blob("example", "text/plain");
    form.append("file", data, "sample.txt");
    let response = new Response(form);
    const text = await response.text();
    if (text.replaceAll("text/plain", "") === text) throw new Error("media type lost");
    console.log("preserved");
}
