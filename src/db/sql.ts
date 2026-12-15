import { desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";

import { ONE_DAY } from "../lib/constants.ts";
import * as schema from "./schema.ts";

export function InitDb(d1Db: D1Database) {
    const db = drizzle(d1Db);

    const sql = {
        songs: {
            upload: async (
                songId: string,
                commonName: string,
                audioHash: string,
                imageHash: string,
            ) => {
                console.log(songId, commonName, audioHash, imageHash);
                return await db.insert(schema.songs).values({
                    songId,
                    commonName,
                    audioHash,
                    imageHash,
                });
            },

            delete: async (songId: string) => {
                return await db
                    .delete(schema.songs)
                    .where(eq(schema.songs.songId, songId));
            },

            get: async (songId: string): Promise<schema.Song | undefined> => {
                return await db
                    .select()
                    .from(schema.songs)
                    .where(eq(schema.songs.songId, songId))
                    .get();
            },

            aliases: async (
                songId: string,
                add?: string[],
                remove?: string[],
            ) => {
                const song = await sql.songs.get(songId);
                if (!song) return;

                if (add) {
                    song.aliases.push(...add);
                }

                return await db
                    .update(schema.songs)
                    .set({
                        aliases: song.aliases.filter((a) => {
                            return !remove?.includes(a);
                        }),
                    })
                    .where(eq(schema.songs.songId, songId));
            },

            list: async () => {
                return await db.select().from(schema.songs);
            },
        },
        history: {
            migrateV1ToV2: async () => {
                const oldHistory = await db
                    .select()
                    .from(schema.legacyHistory)
                    .all();

                const newHistory = await db.select().from(schema.history).all();

                const existingDays = newHistory.map((n) => {
                    return n.day;
                });

                // once in a life time for loop instead of forEach from me (cos async)
                for (const old of oldHistory) {
                    if (!existingDays.includes(old.day)) {
                        await sql.history.new(old.day, old.time, {});
                        existingDays.push(old.day);
                    }
                }
            },

            last: async (): Promise<schema.History | undefined> => {
                return await db
                    .select()
                    .from(schema.history)
                    .orderBy(desc(schema.history.day))
                    .limit(1)
                    .get();
            },
            recent: async (days: number = 10): Promise<schema.History[]> => {
                return await db
                    .select()
                    .from(schema.history)
                    .orderBy(desc(schema.history.day))
                    .limit(days)
                    .all();
            },

            new: async (
                day: number,
                time: number,
                seeds: Record<string, { result: unknown; seed: number }>,
            ) => {
                await db.insert(schema.history).values({
                    day,
                    time,
                    seeds,
                });
            },
        },

        users: {
            new: async (
                id: string,
                username: string,
                displayName: string,
                avatarHash: string,
                wasInServerLastCheck: boolean,
            ) => {
                return await db.insert(schema.users).values({
                    id,
                    username,
                    displayName,
                    avatarHash,
                    wasInServerLastCheck,
                });
            },
            updateFromLogin: async (
                id: string,
                wasInLastServerCheck: boolean,
                displayName: string,
                avatarHash: string,
            ) => {
                return await db
                    .update(schema.users)
                    .set({
                        wasInServerLastCheck: wasInLastServerCheck,
                        displayName: displayName,
                        avatarHash: avatarHash,
                    })
                    .where(eq(schema.users.id, id));
            },
            get: async (id: string) => {
                const user = await db
                    .select()
                    .from(schema.users)
                    .where(eq(schema.users.id, id))
                    .get();

                return user;
            },
            fromSession: async (sessionKey: string) => {
                const session = await sql.sessions.get(sessionKey);
                if (!session?.userId) return;

                const user = await sql.users.get(session.userId);

                return user;
            },
        },
        sessions: {
            new: async (userId: string) => {
                const key = crypto.randomUUID();

                await db.insert(schema.sessions).values({
                    sessionKey: key,
                    expiresAt: Date.now() + ONE_DAY * 3,
                    userId,
                });

                return key;
            },

            get: async (sessionKey: string) => {
                const session = await db
                    .select()
                    .from(schema.sessions)
                    .where(eq(schema.sessions.sessionKey, sessionKey))
                    .get();

                if (!session || Date.now() > session.expiresAt) return;

                await sql.sessions.lengthen(sessionKey);

                return session;
            },

            lengthen: async (sessionKey: string) => {
                return await db
                    .update(schema.sessions)
                    .set({
                        expiresAt: Date.now() + ONE_DAY * 3,
                    })
                    .where(eq(schema.sessions.sessionKey, sessionKey));
            },
        },
        codeCollection: {
            put: async (code: string, sessionKey: string) => {
                return await db.insert(schema.codeCollection).values({
                    code: code,
                    sessionKey: sessionKey,
                    expiresAt: Date.now() + ONE_DAY,
                });
            },

            get: async (code: string) => {
                const collect = await db
                    .select()
                    .from(schema.codeCollection)
                    .where(eq(schema.codeCollection.code, code))
                    .get();

                if (!collect) return;

                await db
                    .delete(schema.codeCollection)
                    .where(eq(schema.codeCollection.code, code));

                if (Date.now() > collect.expiresAt) return;

                return collect.sessionKey;
            },
        },
    };
    return sql;
}
