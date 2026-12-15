import { toHash } from "./utils.ts";
import { env } from "cloudflare:workers";

export function publicUrl(folder: string, file: string) {
    return new URL(
        `${folder}${env.S3_ESCAPE_SLASHES}${file}`, // this might be the most insane string ive ever seen
        new URL(env.S3_PUBLIC_URL, "https://guhw.dev/"),
    ).pathname;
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
