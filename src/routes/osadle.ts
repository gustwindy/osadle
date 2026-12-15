import type { RouterType } from "itty-router";

import { fromSeed } from "../../shared/seed.ts";
import { InitDb } from "../db/sql.ts";
import getGames from "../games/index.ts";
import { response, serverFault } from "../lib/responses.ts";
import { env } from "cloudflare:workers";

export function routes(app: RouterType) {
    app.get("/api/today/", async (_request) => {
        if (!env.osadle) {
            return "oh my gosh can you just shut up";
        }
        const sql = InitDb(env.osadle);
        const games = await getGames();

        const last = await sql.history.last();
        if (!last) return serverFault("nothing today");

        return response({
            _: "you know what you're doing, don't you? don't do it !!",
            day: last.day,
            time: last.time,
            games: Object.entries(last.seeds).map(([game, data]) => {
                const config = games.find((v) => {
                    return game === v.id;
                });
                if (!config) return null;
                const supposedResult = fromSeed(data.seed, config.randomizer);
                const altered =
                    JSON.stringify(supposedResult) !==
                    JSON.stringify(data.result);

                return {
                    id: game,
                    seed: data.seed,
                    isAltered: altered,
                    result: altered ? supposedResult : null, // i have gone insane
                    game: config,
                };
            }),
        });
    });
}
