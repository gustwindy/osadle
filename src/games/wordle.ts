import type { OsadleGameConfig } from "../../shared/game.ts";
import { InitDb } from "../db/sql.ts";
import { publicUrl } from "../lib/s3.ts";
import { env } from "cloudflare:workers";

export default async function SongGame(): Promise<OsadleGameConfig> {
    const songs = await InitDb(env.osadle).songs.list();

    return {
        id: "word",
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
            wordList:
                "https://raw.githubusercontent.com/vallleyyy/WordleDictionary/refs/heads/main/wordle_complete_dictionary.txt",
        },
    };
}
