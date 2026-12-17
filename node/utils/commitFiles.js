// Writes several live files as one batch (V2_PLAN §5 Guarantee). Call it only while holding the write lock (withWriteLock).
// 1. Every new file is written to a temp file beside its target, and the old file is copied to a backup.
// 2. A journal lists the batch. From here a crash is finished, not undone: recoverJournal renames the leftover temp files into place.
// 3. The temp files are renamed over the targets in the given order (give the log last of the game files; proposals.json may follow it, the journal rolls the whole batch either way). If a rename fails, the journal is removed and the files already replaced are
//    restored from their backups, so a failure part way leaves every file as it was. A crash during that restore is
//    finished by recoverJournal, which restores the backups of replaced files.
// 4. The backups and the journal are removed.
// A crash before the journal is complete leaves only temp and backup files; recoverJournal deletes them and nothing changed.
import fs from "fs";
import path from "path";
import crypto from "crypto";

// Test seam: the file operations, so a test can make one of them fail part way.
export const io = {
    writeFile: (...a) => fs.promises.writeFile(...a),
    rename: (...a) => fs.promises.rename(...a),
    copyFile: (...a) => fs.promises.copyFile(...a),
    restore: (...a) => fs.promises.rename(...a), // rollback of a failed forward rename
};

export const JournalName = "changes.journal";
export const BatchFiles = ["plotpoints.json", "gamestate.json", "quests.json", "changelog.json", "proposals.json", "summary.json"];
const LeftoverPattern = /^(plotpoints|gamestate|quests|changelog|proposals|summary)\.json\.[0-9a-f]{12}\.(tmp|bak)$/;

const tmpName = (name, id) => `${name}.${id}.tmp`;
const bakName = (name, id) => `${name}.${id}.bak`;
const rmQuiet = (p) => fs.promises.rm(p, { force: true }).catch(() => {});

// shortcut: the temp files and the journal are not fsynced, so a crash of the process is safe but a power loss could roll an empty temp
// file into place. Upgrade (fsync each file and the folder) if this app ever runs where power loss matters.
// files: an object { "plotpoints.json": data, ... } in write order. Every name must be in BatchFiles.
export const commitFiles = async (liveDir, files) => {
    const names = Object.keys(files);
    for (const name of names) if (!BatchFiles.includes(name)) throw new Error(`Not a batch file: ${name}`);
    const id = crypto.randomBytes(6).toString("hex");
    const journalPath = path.join(liveDir, JournalName);
    const cleanup = async () => {
        for (const name of names) { await rmQuiet(path.join(liveDir, tmpName(name, id))); await rmQuiet(path.join(liveDir, bakName(name, id))); }
        await rmQuiet(journalPath);
    };
    try {
        for (const name of names) {
            await io.writeFile(path.join(liveDir, tmpName(name, id)), JSON.stringify(files[name], null, 2), "utf8");
            await io.copyFile(path.join(liveDir, name), path.join(liveDir, bakName(name, id)));
        }
        await io.writeFile(journalPath, JSON.stringify({ id, files: names }), "utf8");
    } catch (err) {
        await cleanup();
        throw err;
    }
    const replaced = [];
    try {
        for (const name of names) {
            await io.rename(path.join(liveDir, tmpName(name, id)), path.join(liveDir, name));
            replaced.push(name);
        }
    } catch (err) {
        // The journal goes first: a crash while restoring must not make recoverJournal roll the remaining temp files forward over
        // restored files. A crash while restoring is handled by recoverJournal (it restores the backups).
        await rmQuiet(journalPath);
        for (const name of replaced.reverse()) await io.restore(path.join(liveDir, bakName(name, id)), path.join(liveDir, name)).catch(() => {});
        await cleanup();
        throw err;
    }
    await cleanup();
};

// Runs at startup, before the server answers. A complete journal is finished (temp files renamed into place, in order);
// without one (or with a half-written one), a backup whose target was already replaced is restored (a crash during rollback),
// and the leftover temp and backup files are deleted.
export const recoverJournal = async (liveDir) => {
    const journalPath = path.join(liveDir, JournalName);
    let journal = null;
    try {
        const parsed = JSON.parse(await fs.promises.readFile(journalPath, "utf8"));
        if (typeof parsed?.id === "string" && /^[0-9a-f]{12}$/.test(parsed.id) && Array.isArray(parsed.files) && parsed.files.every((f) => BatchFiles.includes(f))) journal = parsed;
    } catch { /* no journal, or a half-written one: nothing was committed */ }
    if (journal) {
        for (const name of journal.files) {
            const tmp = path.join(liveDir, tmpName(name, journal.id));
            if (fs.existsSync(tmp)) await fs.promises.rename(tmp, path.join(liveDir, name));
        }
    }
    let entries = [];
    try { entries = await fs.promises.readdir(liveDir); } catch { return { finished: false }; }
    if (!journal) {
        // No journal but a backup: the crash came during a rollback (the journal goes first). A backup whose temp file is gone belongs to a
        // target that was already replaced, so put the old file back. A backup whose temp file is still there was copied before any rename
        // (and may be half copied), so it is not used.
        for (const entry of entries) {
            const m = /^(.+\.json)\.([0-9a-f]{12})\.bak$/.exec(entry);
            if (m && LeftoverPattern.test(entry) && !entries.includes(tmpName(m[1], m[2]))) await fs.promises.rename(path.join(liveDir, entry), path.join(liveDir, m[1]));
        }
        try { entries = await fs.promises.readdir(liveDir); } catch { return { finished: false }; }
    }
    for (const entry of entries) if (LeftoverPattern.test(entry)) await rmQuiet(path.join(liveDir, entry));
    await rmQuiet(journalPath);
    return { finished: !!journal };
};
