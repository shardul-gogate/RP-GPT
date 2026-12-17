import fs from "fs";
import path from "path";
import crypto from "crypto";

export const getGameFilesToCopy = () => {
    return [
        "gamestate.json",
        "plotpoints.json",
        "progress.json",
        "quests.json",
        "ollamasettings.json",
        "summary.json",
        "changelog.json",
        "proposals.json"
    ];
};

// Makes sure dataDir/live has every game file: an existing live file is kept untouched, a missing one is created from the seed.
// A symlinked live/, a symlink at live/<file> or a non-folder live stops startup, so play data never lands outside the data folder.
export const ensureDataFiles = (dataDir, seedDir) => {
    const liveDir = path.join(dataDir, "live");
    if (isLink(liveDir)) throw new Error(`${liveDir} is a symlink. Remove the link (or point RPGPT_DATA_DIR elsewhere) and restart.`);
    try { fs.mkdirSync(liveDir, { recursive: true }); } catch (err) {
        if (err.code === "EEXIST" || err.code === "ENOTDIR") throw new Error(`${liveDir} exists but is not a folder. Rename or delete it and restart.`);
        throw err;
    }
    for (const file of getGameFilesToCopy()) {
        const live = path.join(liveDir, file);
        if (isLink(live) && !fs.existsSync(live)) throw new Error(`${live} is a dangling symlink; reads and writes of this file would go through the link. Remove the link and restart.`);
        if (fs.existsSync(live)) continue;
        try {
            fs.copyFileSync(path.join(seedDir, file), live, fs.constants.COPYFILE_EXCL);
            console.log(`Created live/${file} from seed.`);
        } catch (err) {
            if (err.code === "ENOENT") throw new Error(`Missing seed file ${path.join(seedDir, file)}; restore it from git.`);
            if (err.code !== "EEXIST") throw err;
        }
    }
};

const isLink = (p) => { try { return fs.lstatSync(p).isSymbolicLink(); } catch { return false; } };

// One in-process queue for everything that changes live/: file writes, Save and the Load Game swap run one at a time,
// so a write cannot land in a live/ folder that a load is replacing (and a late write cannot undo a load).
// shortcut: in-process only; a second server process on the same data folder is not covered.
let writeQueueTail = Promise.resolve();
export const withWriteLock = (fn) => {
    const run = writeQueueTail.then(fn);
    writeQueueTail = run.then(() => {}, () => {});
    return run;
};

// Reads wait for a running Load/Save/write, so a GET never sees live/ half swapped. Never call it from inside withWriteLock (it would wait for itself).
export const readFile = (filePath) => withWriteLock(() => readFileNow(filePath));

// For code that already holds the write lock (a check-then-write across files). Never call it outside withWriteLock.
export const readFileNow = async (filePath) => {
    try {
        const data = await fs.promises.readFile(filePath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error(`Error reading file ${filePath}:`, err);
        throw new Error(`Failed to read data from ${filePath}`);
    }
};

// Writes to a temp file next to the target, then renames it over the target, so a failed write never leaves a half-written file.
export const writeFile = (filePath, data) => withWriteLock(() => writeFileNow(filePath, data));

export const writeFileNow = async (filePath, data) => {
    const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    try {
        await fs.promises.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
        await fs.promises.rename(tmpPath, filePath);
    } catch (err) {
        await fs.promises.rm(tmpPath, { force: true }).catch(() => {});
        console.error(`Error writing file ${filePath}:`, err);
        throw new Error(`Failed to write data to ${filePath}`);
    }
};

export const makeDirectory = async (newDirPath) => {
    try {
        await fs.promises.mkdir(newDirPath, { recursive: true });
    } catch (err) {
        console.error(`Error creating directory ${newDirPath}:`, err);
        throw new Error(`Failed to create directory ${newDirPath}`);
    }
};

export const copyFile = async (sourcePath, destPath) => {
    try {
        await fs.promises.copyFile(sourcePath, destPath);
    } catch (err) {
        console.error(`Error copying file ${sourcePath} to ${destPath}:`, err);
        throw new Error(`Failed to copy file ${sourcePath} to ${destPath}`);
    }
};

// Refuses a symlink at any of the paths (copyFile would follow it and read or write outside the save/data dirs). Missing paths are fine.
export const assertNoSymlinks = async (paths) => {
    for (const p of paths) {
        try {
            if ((await fs.promises.lstat(p)).isSymbolicLink()) {
                throw Object.assign(new Error(`Refusing symlink ${p}`), { code: "ESYMLINK" });
            }
        } catch (err) {
            if (err.code !== "ENOENT") throw err;
        }
    }
};
