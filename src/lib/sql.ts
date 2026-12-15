import { ONE_DAY } from "./constants.ts";

export const sql = {
    songs: {
        upload: async (
            db: D1Database,
            songId: string,
            commonName: string,
            audioHash: string,
            imageHash: string,
        ) => {
            return await db
                .prepare(
                    "INSERT INTO songs (songId, commonName, audioHash, imageHash) VALUES (?,?,?,?)",
                )
                .bind(songId, commonName, audioHash, imageHash)
                .run();
        },
        delete: async (db: D1Database, songId: string) => {
            return await db
                .prepare("DELETE FROM songs WHERE songId = ?")
                .bind(songId)
                .run();
        },
        get: async (db: D1Database, songId: string) => {
            return sql.songs.parseDb(
                <DbSong>(
                    await db
                        .prepare("SELECT * FROM songs WHERE songId = ?")
                        .bind(songId)
                        .first()
                ),
            );
        },
        aliases: async (
            db: D1Database,
            songId: string,
            add?: string[],
            remove?: string[],
        ) => {
            const song: DbSong | null = await db
                .prepare("SELECT * FROM songs WHERE songId = ?")
                .bind(songId)
                .first();

            if (!song) return;

            const aliases: string[] = JSON.parse(song.aliases);

            if (add) {
                aliases.push(...add);
            }

            const updated = JSON.stringify(
                aliases.filter((a) => {
                    return !remove?.includes(a);
                }),
            );

            return await db
                .prepare("UPDATE songs SET aliases = ? WHERE songId = ?")
                .bind(updated, songId)
                .run();
        },
        list: async (db: D1Database) => {
            return (<D1Result<DbSong>>(
                await db.prepare("SELECT * FROM songs").run()
            )).results.map((a) => sql.songs.parseDb(a));
        },

        parseDb: (raw: DbSong): Song => {
            return {
                songId: raw.songId,
                commonName: raw.commonName,
                aliases: JSON.parse(raw.aliases),
                audioHash: raw.audioHash,
                imageHash: raw.imageHash,
            };
        },
    },
    history: {
        last: async (db: D1Database) => {
            return <History | null>(
                await db
                    .prepare("SELECT * FROM history ORDER BY day DESC LIMIT 1")
                    .first()
            );
        },
        recent: async (db: D1Database) => {
            return <History[] | null>(
                (<D1Result<History>>(
                    await db
                        .prepare(
                            "SELECT * FROM history ORDER BY day DESC LIMIT 10",
                        )
                        .run()
                )).results
            );
        },
        new: async (
            db: D1Database,
            day: number,
            time: number,
            songId: string,
            startPercent: number,
        ) => {
            return await db
                .prepare(
                    "INSERT INTO history (day, time, songId, startPercent) VALUES (?,?,?,?)",
                )
                .bind(day, time, songId, startPercent)
                .run();
        },
    },
    users: {
        new: async (
            db: D1Database,
            id: string,
            username: string,
            displayName: string,
            avatarHash: string,
            wasInServerLastCheck: boolean,
        ) => {
            return await db
                .prepare(
                    "INSERT INTO users (id, username, displayName, avatarHash, wasInServerLastCheck) VALUES (?,?,?,?,?)",
                )
                .bind(
                    id,
                    username,
                    displayName,
                    avatarHash,
                    wasInServerLastCheck,
                )
                .run();
        },

        updateFromLogin: async (
            db: D1Database,
            id: string,
            wasInServerLastCheck: boolean,
            displayName: string,
            avatarHash: string,
        ) => {
            return await db
                .prepare(
                    "UPDATE users SET wasInServerLastCheck = ?, displayName = ?, avatarHash = ? WHERE id = ?",
                )
                .bind(wasInServerLastCheck, displayName, avatarHash, id)
                .run();
        },

        get: async (db: D1Database, id: string): Promise<User | undefined> => {
            const user: DbUser | null = await db
                .prepare("SELECT * FROM users WHERE id = ?")
                .bind(id)
                .first();

            if (!user) return;

            return {
                id: user.id,
                username: user.username,
                displayName: user.displayName,

                avatarHash: user.avatarHash,
                isAdmin: user.isAdmin,

                streak: user.streak,
                // erm what the frick
                lastPlaySession:
                    user.lastPlaySession.length > 2
                        ? JSON.parse(user.lastPlaySession)
                        : null,
            };
        },

        fromSession: async (
            db: D1Database,
            sessionKey: string,
        ): Promise<User | undefined> => {
            const session = await sql.sessions.get(db, sessionKey);
            if (!session) return;

            const user = await sql.users.get(db, session.userId);
            if (!user) return;

            return user;
        },
    },

    sessions: {
        new: async (db: D1Database, userId: string) => {
            const key = crypto.randomUUID();
            await db
                .prepare(
                    "INSERT INTO sessions (sessionKey, expiresAt, userId) VALUES (?,?,?)",
                )
                .bind(key, Date.now() + ONE_DAY * 3, userId)
                .run();
            return key;
        },
        get: async (
            db: D1Database,
            sessionKey: string,
        ): Promise<Session | undefined> => {
            const session: Session | null = await db
                .prepare("SELECT * FROM sessions WHERE sessionKey = ?")
                .bind(sessionKey)
                .first();

            if (!session || Date.now() > session.expiresAt) return;

            await sql.sessions.lengthen(db, session.sessionKey);

            return session;
        },
        lengthen: async (db: D1Database, sessionKey: string) => {
            return await db
                .prepare(
                    "UPDATE sessions SET expiresAt = ? WHERE sessionKey = ?",
                )
                .bind(Date.now() + ONE_DAY * 3, sessionKey)
                .run();
        },
    },
    codeCollection: {
        put: async (db: D1Database, code: string, sessionKey: string) => {
            await db
                .prepare(
                    "INSERT INTO codeCollection (code, sessionKey, expiresAt) VALUES (?,?,?)",
                )
                .bind(code, sessionKey, Date.now() + ONE_DAY)
                .run();
        },
        get: async (
            db: D1Database,
            code: string,
        ): Promise<string | undefined> => {
            const collect: {
                code: string;
                sessionKey: string;
                expiresAt: number;
            } | null = await db
                .prepare("SELECT * FROM codeCollection WHERE code = ?")
                .bind(code)
                .first();
            if (!collect) return;

            await db
                .prepare("DELETE FROM codeCollection WHERE code = ?")
                .bind(code)
                .run();

            if (Date.now() > collect.expiresAt) {
                return;
            }

            return collect.sessionKey;
        },
    },
};

type DbUser = {
    id: string;
    username: string;
    displayName: string;
    avatarHash: string;
    isAdmin: boolean;
    streak: number;
    lastPlaySession: string;
};

export type User = {
    id: string;

    username: string;
    displayName: string;

    isAdmin: boolean;
    avatarHash: string;

    streak: number;
    lastPlaySession?: {
        day: number;
        guessArtistIds: number[];
        startTime: number;
        endTime: number;
    };
};

export type Session = {
    sessionKey: string;
    expiresAt: number;
    userId: string;
};

type DbSong = {
    songId: string;
    commonName: string;
    aliases: string;
    audioHash: string;
    imageHash: string;
};

export type Song = {
    songId: string;
    commonName: string;
    aliases: string[];
    audioHash: string;
    imageHash: string;
};

export type History = {
    day: number;
    time: number;
    songId: string;
    startPercent: number;
};
