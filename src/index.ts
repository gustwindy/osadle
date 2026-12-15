import { IttyRouter, type RouterType } from "itty-router";

import { fromSeed } from "../shared/seed.ts";
import { InitDb } from "./db/sql.ts";
import getGames from "./games/index.ts";
import { ONE_DAY } from "./lib/constants.ts";
import { getValidSeed } from "./lib/picker.ts";
import { notFound } from "./lib/responses.ts";
import { adminRoutes } from "./routes/admin.ts";
import { authRoutes } from "./routes/auth.ts";
import { routes } from "./routes/osadle.ts";
import { env } from "cloudflare:workers";
export interface Env {
    public: {
        fetch(request: Request): Promise<Response>;
    };
    __router?: RouterType;
}

export default {
    async fetch(
        request: Request,
        appEnv: Env,
        _ctx: ExecutionContext,
    ): Promise<Response> {
        if (!appEnv.__router) {
            const router = IttyRouter();
            adminRoutes(router);
            authRoutes(router);
            routes(router);

            router.all("*", async (request: Request, env: Env) => {
                const response = await env.public.fetch(request);

                if (response.status !== 404) {
                    return response;
                }

                return notFound();
            });
            appEnv.__router = router;
        }

        return appEnv.__router.fetch(request, appEnv);
    },

    async scheduled(
        _controller: ScheduledController,
        _appEnv: Env,
        _ctx: ExecutionContext,
    ) {
        if (!env.osadle) {
            console.error(
                "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            );
            return;
        }
        const sql = InitDb(env.osadle);
        const games = await getGames();
        await sql.history.migrateV1ToV2();

        const last = await sql.history.last();
        if (last == null || last.time + ONE_DAY < Math.ceil(Date.now())) {
            const nextDay = (last?.day ?? 0) + 1;
            const dataToday: Record<string, { seed: number; result: unknown }> =
                {};
            games.forEach((game) => {
                const seed = getValidSeed(
                    game.randomizer,
                    last?.seeds[game.id]?.seed,
                );
                dataToday[game.id] = {
                    seed,
                    result: fromSeed(seed, game.randomizer),
                };
            });

            await sql.history.new(nextDay, Math.ceil(Date.now()), dataToday);
        }
        console.log(last?.time);
    },
};
