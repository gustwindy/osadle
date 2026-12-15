import { toHash } from "./utils.ts";
import { env } from "cloudflare:workers";

export function publicUrl(folder: string, file: string) {
    // i am FRIED
    const url = new URL(
        `${folder}${env.S3_ESCAPE_SLASHES}${file}`,
        new URL(env.S3_PUBLIC_URL, "https://non.existent.url/"),
    );
    if (url.host === "non.existent.url")
        // in other words, if there is no hostname...
        return new URL(url.pathname, env.S3_PUBLIC_URL);
    return url.pathname;
}

export async function upload(
    folder: string,
    file: File,
    assumeTypeIfNoMimeType: string,
) {
    const buffer = await file.arrayBuffer();

    const hash = await toHash(buffer);

    console.log(folder, hash, file.type);
    console.log(env.osadle_bucket);

    await env.osadle_bucket?.put(`${folder}/${hash}`, buffer, {
        httpMetadata: {
            contentType:
                file.type.length > 1 ? file.type : assumeTypeIfNoMimeType,
        },
    });

    return hash;
}
