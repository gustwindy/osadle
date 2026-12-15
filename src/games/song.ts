import type { OsadleGameConfig } from "../../shared/game.ts";
import { InitDb } from "../db/sql.ts";
import { publicUrl } from "../lib/s3.ts";
import { env } from "cloudflare:workers";

export default async function SongGame(): Promise<OsadleGameConfig> {
    if (!env.osadle) {
        throw "aaaaaaaaaaaaaa shut up shutup";
    }
    const songs = await InitDb(env.osadle).songs.list();

    return {
        id: "song",
        randomizer: {
            startPercent: {
                type: "range",
                decimals: false,
                min: 5,
                max: 90,
            },
            songId: {
                type: "list",
                options: songs.map((v) => {
                    return v.songId;
                }),
                avoidRepeats: true,
            },
        },
        data: {
            songs: songs.map((a) => {
                return {
                    id: a.songId,
                    name: a.commonName,
                    aliases: a.aliases,
                    image: publicUrl("thumbnails", a.imageHash),
                    audio: publicUrl("music", a.audioHash),
                };
            }),
        },
    };
}
