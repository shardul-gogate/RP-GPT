import fs from "fs";
import path from "path";
import { ApiPaths, LiveDir, SavedGamesDir, SeedDir, DataDir } from "../utils/constants.js";
import { makeDirectory, copyFile, getGameFilesToCopy, assertNoSymlinks, withWriteLock } from "../utils/fileHelpers.js";
import crypto from "crypto";
import { validGameName, validateResourceBody, resourceForFile } from "../utils/validator.js";
import { checkGameStatePointers } from "../utils/worldValidator.js";
import { trimLog } from "../utils/changeEngine.js";
import { validateChangeLog } from "../utils/changeLogValidator.js";
import { cancelAll } from "../utils/worldRuns.js";
import { cancelAllStreams } from "./ollama.js";

export default function register(app) {
    app.post(ApiPaths.Api_FullSave, async (req, res) => {
        const { gameName } = req.body ?? {};

        if (!validGameName(gameName)) {
            return res.status(400).json({ ok: false, message: "Invalid save name." });
        }

        const dataDir = LiveDir;
        const savedGamesDir = SavedGamesDir;
        const newSaveDir = path.join(savedGamesDir, gameName);

        try {
            // Refuse a symlink or file at the target; a missing path or a real directory is fine.
            if ((await exists(newSaveDir)) && !(await isSaveDir(gameName))) {
                return res.status(409).json({ ok: false, message: `'${gameName}' is not a save folder.` });
            }
            await makeDirectory(newSaveDir);

            const filesToCopy = getGameFilesToCopy();
            // Under the write lock so a Load Game cannot swap live/ while it is being copied.
            await withWriteLock(async () => {
                await assertNoSymlinks(filesToCopy.flatMap((f) => [path.join(dataDir, f), path.join(newSaveDir, f)]));
                for (const file of filesToCopy) {
                    const sourcePath = path.join(dataDir, file);
                    const destPath = path.join(newSaveDir, file);
                    if (file === "changelog.json") await copyChangeLog(sourcePath, destPath);
                    else await copyFile(sourcePath, destPath);
                }
            });

            res.json({ ok: true, message: `Game saved successfully as '${gameName}'.` });
        } catch (err) {
            if (err.code === "ESYMLINK") return res.status(409).json({ ok: false, message: `'${gameName}' contains a symbolic link.` });
            console.error(`Error during full save for '${gameName}':`, err);
            res.status(500).json({ ok: false, message: "Failed to save game." });
        }
    });

    app.post(ApiPaths.Api_LoadGame, async (req, res) => {
        const { gameName } = req.body ?? {};

        if (!validGameName(gameName)) {
            return res.status(400).json({ ok: false, message: "Invalid save name." });
        }

        const dataDir = LiveDir;
        const savedGamesDir = SavedGamesDir;
        const loadDir = path.join(savedGamesDir, gameName);

        try {
            if (!(await isSaveDir(gameName))) {
                return res.status(404).json({ ok: false, message: `Save '${gameName}' not found.` });
            }
            const filesToCopy = getGameFilesToCopy();
            await assertNoSymlinks(filesToCopy.flatMap((f) => [path.join(loadDir, f), path.join(dataDir, f)]));

            await withWriteLock(async () => {
                await swapInSave(loadDir);
                // Running AI calls belong to the old game: cancel them, and any result that arrives later is dropped (worldRuns epoch).
                cancelAll();
                cancelAllStreams();
            });

            res.json({ ok: true, message: `Game loaded successfully from '${gameName}'.` });
        } catch (err) {
            if (err.code === "ESYMLINK") return res.status(409).json({ ok: false, message: `'${gameName}' contains a symbolic link.` });
            if (err.code === "EBADSAVE") return res.status(400).json({ ok: false, message: err.message });
            console.error(`Error during load for '${gameName}':`, err);
            res.status(500).json({ ok: false, message: "Failed to load game." });
        }
    });

    // Newest first. Only real directories (symlinks and stray files are skipped) with a valid name.
    app.get(ApiPaths.Api_SavedGames, async (req, res) => {
        try {
            await fs.promises.mkdir(SavedGamesDir, { recursive: true });
            const entries = await fs.promises.readdir(SavedGamesDir, { withFileTypes: true });
            const saves = [];
            for (const entry of entries) {
                if (!entry.isDirectory() || !validGameName(entry.name)) continue;
                try {
                    saves.push({ name: entry.name, modified: await lastModified(path.join(SavedGamesDir, entry.name)) });
                } catch (err) {
                    console.error(`Skipping unreadable save '${entry.name}':`, err);
                }
            }
            saves.sort((a, b) => b.modified.localeCompare(a.modified) || a.name.localeCompare(b.name));
            res.json({ ok: true, data: saves });
        } catch (err) {
            console.error("Error listing saved games:", err);
            res.status(500).json({ ok: false, message: "Failed to list saved games." });
        }
    });

    app.post(ApiPaths.Api_SavedGames_Rename, async (req, res) => {
        const { gameName, newName } = req.body ?? {};

        if (!validGameName(gameName) || !validGameName(newName)) {
            return res.status(400).json({ ok: false, message: "Invalid save name." });
        }

        try {
            if (!(await isSaveDir(gameName))) {
                return res.status(404).json({ ok: false, message: `Save '${gameName}' not found.` });
            }
            // shortcut: check-then-rename can race with a concurrent save of newName; fine for a single-user local app.
            // A case-only rename on a case-insensitive filesystem finds the source itself: allow it if it is the same inode.
            if (await exists(path.join(SavedGamesDir, newName)) && !(await isSameDir(gameName, newName))) {
                return res.status(409).json({ ok: false, message: `A save named '${newName}' already exists.` });
            }
            await fs.promises.rename(path.join(SavedGamesDir, gameName), path.join(SavedGamesDir, newName));
            res.json({ ok: true, message: `Renamed '${gameName}' to '${newName}'.` });
        } catch (err) {
            if (err.code === "ENOTEMPTY" || err.code === "EEXIST") {
                return res.status(409).json({ ok: false, message: `A save named '${newName}' already exists.` });
            }
            console.error(`Error renaming '${gameName}':`, err);
            res.status(500).json({ ok: false, message: "Failed to rename save." });
        }
    });

    app.post(ApiPaths.Api_SavedGames_Delete, async (req, res) => {
        const { gameName } = req.body ?? {};

        if (!validGameName(gameName)) {
            return res.status(400).json({ ok: false, message: "Invalid save name." });
        }

        try {
            if (!(await isSaveDir(gameName))) {
                return res.status(404).json({ ok: false, message: `Save '${gameName}' not found.` });
            }
            await fs.promises.rm(path.join(SavedGamesDir, gameName), { recursive: true });
            res.json({ ok: true, message: `Deleted '${gameName}'.` });
        } catch (err) {
            console.error(`Error deleting '${gameName}':`, err);
            res.status(500).json({ ok: false, message: "Failed to delete save." });
        }
    });
}

// An over-cap log would make Load Game refuse the save, so the saved copy is trimmed (oldest entries first, a group whole).
// A log that is not a readable array is copied as it is; Load Game checks it.
const copyChangeLog = async (sourcePath, destPath) => {
    let entries;
    try { entries = JSON.parse(await fs.promises.readFile(sourcePath, "utf8")); } catch { entries = null; }
    if (!Array.isArray(entries) || validateChangeLog(entries) === null) return copyFile(sourcePath, destPath);
    const trimmed = trimLog(entries, 0);
    if (validateChangeLog(trimmed) !== null) return copyFile(sourcePath, destPath);
    await fs.promises.writeFile(destPath, JSON.stringify(trimmed, null, 2), "utf8");
};

const exists = (p) => fs.promises.lstat(p).then(() => true, (err) => {
    if (err.code === "ENOENT") return false;
    throw err;
});

// A case-only rename (a -> A) only when both names point at the same directory.
const isSameDir = async (a, b) => {
    if (a === b || a.toLowerCase() !== b.toLowerCase()) return false;
    const [sa, sb] = await Promise.all([a, b].map((n) => fs.promises.lstat(path.join(SavedGamesDir, n))));
    return sa.ino === sb.ino && sa.dev === sb.dev;
};

// True only for a real directory (not a symlink) that sits directly inside SavedGamesDir.
const isSaveDir = async (name) => {
    const target = path.resolve(SavedGamesDir, name);
    if (path.dirname(target) !== path.resolve(SavedGamesDir)) return false;
    try {
        return (await fs.promises.lstat(target)).isDirectory();
    } catch (err) {
        if (err.code === "ENOENT") return false;
        throw err;
    }
};

// Newest mtime of the game files (an overwrite save does not change the directory's own mtime).
const lastModified = async (dir) => {
    let newest = (await fs.promises.stat(dir)).mtimeMs;
    for (const file of getGameFilesToCopy()) {
        try {
            newest = Math.max(newest, (await fs.promises.stat(path.join(dir, file))).mtimeMs);
        } catch (err) {
            if (err.code !== "ENOENT") throw err;
        }
    }
    return new Date(newest).toISOString();
};

// All or nothing: every game file is read from the save (or from the seed when the save lacks it, e.g. an older save),
// checked, and written into a staging folder beside live/. Only then is the staging folder renamed into place,
// so a failure at any step leaves live/ as it was.
// shortcut: the two renames are not one atomic step; if the second fails the first is undone. A crash between them leaves live.old-* beside live/.
const liveTheme = async () => {
    try { return JSON.parse(await fs.promises.readFile(path.join(LiveDir, "ollamasettings.json"), "utf8")).theme; } catch { return undefined; }
};

const swapInSave = async (loadDir) => {
    const suffix = `${process.pid}-${crypto.randomBytes(4).toString("hex")}`;
    const stageDir = path.join(DataDir, `live.new-${suffix}`);
    const oldDir = path.join(DataDir, `live.old-${suffix}`);
    try {
        await fs.promises.mkdir(stageDir);
        const parsed = {};
        for (const file of getGameFilesToCopy()) {
            const inSave = path.join(loadDir, file);
            const source = (await exists(inSave)) ? inSave : path.join(SeedDir, file);
            const text = await fs.promises.readFile(source, "utf8");
            let invalid;
            try { parsed[file] = JSON.parse(text); invalid = validateResourceBody(resourceForFile[file], parsed[file]); } catch { invalid = "not valid JSON."; }
            if (invalid) throw Object.assign(new Error(`Save has an invalid ${file}: ${invalid}`), { code: "EBADSAVE" });
            let out = text;
            if (file === "ollamasettings.json") {
                // The theme is a player preference, not game data: Load Game keeps the live one (none stays none), whatever the save holds.
                const keep = await liveTheme();
                // The two fields removed in V2-S16 (an old save may still hold them) are dropped too, so a later settings write is not refused.
                const { systemInstructions, summaryInstructions, ...rest } = parsed[file];
                const hadOld = "systemInstructions" in parsed[file] || "summaryInstructions" in parsed[file];
                if (hadOld || parsed[file].theme !== keep) {
                    const { theme, ...bare } = rest;
                    parsed[file] = keep === undefined ? bare : { ...bare, theme: keep };
                    out = JSON.stringify(parsed[file], null, 2);
                }
            }
            await fs.promises.writeFile(path.join(stageDir, file), out, "utf8");
        }
        // The pointers of the saved game state must lead to items in the saved plot points.
        const badPointer = checkGameStatePointers(parsed["gamestate.json"], parsed["plotpoints.json"]);
        if (badPointer) throw Object.assign(new Error(`Save has an invalid gamestate.json: ${badPointer}`), { code: "EBADSAVE" });
        await fs.promises.rename(LiveDir, oldDir);
        try {
            await fs.promises.rename(stageDir, LiveDir);
        } catch (err) {
            await fs.promises.rename(oldDir, LiveDir);
            throw err;
        }
        await fs.promises.rm(oldDir, { recursive: true, force: true }).catch(() => {});
    } finally {
        await fs.promises.rm(stageDir, { recursive: true, force: true }).catch(() => {});
    }
};
