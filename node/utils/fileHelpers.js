import fs from "fs";
import path from "path";

export const getGameFilesToCopy = () => {
    return [
        "gamestate.json",
        "plotpoints.json",
        "progress.json",
        "quests.json",
        "ollamasettings.json",
        "summary.json"
    ];
};

const isJson = (file) => {
    try { JSON.parse(fs.readFileSync(file, "utf8")); return true; } catch { return false; }
};

// Makes sure dataDir/live has every game file. Per file: an existing live file is kept untouched; else a
// legacy dataDir/<file> (the pre-S7 location) is COPIED in; else it is created from the seed. The legacy file is never
// changed or deleted. A legacy symlink, non-file or invalid-JSON file is not copied (a warning names it) and the seed is used.
export const ensureDataFiles = (dataDir, seedDir) => {
    const liveDir = path.join(dataDir, "live");
    if (isLink(liveDir)) {
        console.warn(`${liveDir} is a symlink; nothing was created or copied. Remove the link (or point RPGPT_DATA_DIR elsewhere) and restart.`);
        return;
    }
    try { fs.mkdirSync(liveDir, { recursive: true }); } catch (err) {
        if (err.code === "EEXIST" || err.code === "ENOTDIR") throw new Error(`${liveDir} exists but is not a folder. Rename or delete it and restart.`);
        throw err;
    }
    const migrated = [];
    for (const file of getGameFilesToCopy()) {
        const live = path.join(liveDir, file);
        if (isLink(live)) {
            if (!fs.existsSync(live)) console.warn(`${live} is a dangling symlink; skipped. Reads of this file will fail until you remove the link.`);
            continue;
        }
        if (fs.existsSync(live)) continue;
        const legacy = path.join(dataDir, file);
        if (copyLegacy(legacy, live)) { migrated.push(file); continue; }
        try {
            fs.copyFileSync(path.join(seedDir, file), live, fs.constants.COPYFILE_EXCL);
            console.log(`Created live/${file} from seed.`);
        } catch (err) {
            if (err.code === "ENOENT") throw new Error(`Missing seed file ${path.join(seedDir, file)}; restore it from git.`);
            if (err.code !== "EEXIST") throw err;
        }
    }
    if (migrated.length) console.log(`Copied ${migrated.join(", ")} from ${dataDir} into ${liveDir}. The old files were left in place and can be deleted by hand.`);
};

const isLink = (p) => { try { return fs.lstatSync(p).isSymbolicLink(); } catch { return false; } };

// True when the legacy file was copied. False (never throws) when there is nothing usable to copy.
const copyLegacy = (legacy, live) => {
    let st;
    try { st = fs.lstatSync(legacy); } catch (err) {
        if (err.code === "ENOENT") return false;
        console.warn(`Cannot read legacy file ${legacy} (${err.code}); not migrated.`);
        return false;
    }
    if (!st.isFile()) { console.warn(`Legacy file ${legacy} is not a regular file; not migrated.`); return false; }
    if (!isJson(legacy)) { console.warn(`Legacy file ${legacy} is not valid JSON; not migrated, left in place. Fix or delete it by hand.`); return false; }
    try {
        fs.copyFileSync(legacy, live, fs.constants.COPYFILE_EXCL);
        return true;
    } catch (err) {
        if (err.code !== "EEXIST") console.warn(`Could not copy ${legacy} (${err.code}); not migrated.`);
        return false;
    }
};

export const readFile = async (filePath) => {
    try {
        const data = await fs.promises.readFile(filePath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error(`Error reading file ${filePath}:`, err);
        throw new Error(`Failed to read data from ${filePath}`);
    }
};

export const writeFile = async (filePath, data) => {
    try {
        await fs.promises.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
    } catch (err) {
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
