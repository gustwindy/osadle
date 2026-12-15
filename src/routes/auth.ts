/** biome-ignore-all lint/style/useNamingConvention: a lot of API calls with naming conventions that aren't ours */

import type { RouterType } from "itty-router";

import { response, serverFault, yourFault } from "../lib/responses.ts";
import { sql } from "../lib/sql.ts";
import { env } from "cloudflare:workers";

async function checkCode(baseUrl: string, code: string) {
    const resp = await fetch("https://discord.com/api/v10/oauth2/token", {
        method: "POST",
        body: new URLSearchParams({
            grant_type: "authorization_code",
            code: code,
            redirect_uri:
                new URL("/auth", baseUrl).toString() ??
                "it matters not to me, nor to anyone else", // ????

            client_id: env.DISCORD_APP_ID,
            client_secret: env.DISCORD_OAUTH_SECRET,
        }),
    });
    if (!resp.ok) return;
    const data: {
        scope: string;
        access_token: string;
    } = await resp.json();
    const scopes = data.scope.split(" ");
    const token = data.access_token;

    return { scopes, token };
}

async function isInServer(token: string) {
    const resp = await fetch("https://discord.com/api/v10/users/@me/guilds", {
        headers: {
            Authorization: `Bearer ${token}`,
        },
    });

    if (!resp.ok) return;
    const servers: {
        id: string;
        name: string;
    }[] = await resp.json();
    const whitelist = env.DISCORD_GUILD_IDS.split(" ");

    const valid = servers.filter((server) => {
        return whitelist.includes(server.id.toString());
    });

    valid.sort((a, b) => Number(a.id) - Number(b.id));
    if (valid.length < 1) return false;

    return valid[0]?.id;
}

async function getUser(token: string) {
    const resp = await fetch("https://discord.com/api/v10/users/@me", {
        headers: {
            Authorization: `Bearer ${token}`,
        },
    });

    if (!resp.ok) return;
    const user: {
        id: string;
        username: string;
        avatar?: string;
        global_name?: string;
    } = await resp.json();

    return user;
}

export function authRoutes(app: RouterType) {
    app.get("/auth/", async (request) => {
        const code = request.query.code;
        if (!code) {
            return env.public.fetch(
                new URL("/other/redirect.html", request.url),
            );
        }

        const codeResult = await checkCode(request.url, code.toString());

        if (!codeResult)
            return serverFault(
                "ughh dont ping windy. discord just didnt accept it, so do it again",
            );
        const { scopes, token } = codeResult;

        if (!scopes.includes("guilds"))
            return yourFault(
                "why'd you do that??? do it again (missing guilds)",
            );
        if (!scopes.includes("identify"))
            return yourFault(
                "why'd you do that??? do it again (missing identify)",
            );
        if (!scopes.includes("guilds.members.read"))
            return yourFault(
                "why'd you do that??? do it again (missing guilds members wtv js do it again u know what u did)",
            );

        const discordUser = await getUser(token);
        if (discordUser === undefined)
            return serverFault(
                "wait a little and try again. discord doesn't want me to know ur user id",
            );

        let user = await sql.users.get(env.osadle, discordUser?.id);
        const check = (await isInServer(token)) !== false;

        if (user) {
            await sql.users.updateFromLogin(
                env.osadle,
                user.id,
                check,
                user.displayName,
                user.avatarHash,
            );
        } else {
            await sql.users.new(
                env.osadle,
                discordUser.id,
                discordUser.username,
                discordUser.global_name ?? discordUser.username,
                discordUser.avatar ?? "undefined", // erm
                check,
            );

            user = await sql.users.get(env.osadle, discordUser.id);
        }
        if (!user)
            return serverFault(
                "account couldn't be created for some whatever reason",
            );

        const cookie = await sql.sessions.new(env.osadle, user.id);

        await sql.codeCollection.put(env.osadle, code.toString(), cookie);

        return env.public.fetch(new URL("/other/auth.html", request.url));
    });
    app.get("/auth/collect", async (request) => {
        const { code } = request.query;
        if (!code) return yourFault("what are we even doing");
        const key = await sql.codeCollection.get(env.osadle, code.toString());
        if (!key) return serverFault("ayayay");
        return response(key);
    });
}
