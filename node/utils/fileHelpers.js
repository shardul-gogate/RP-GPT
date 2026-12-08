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

// Creates any missing live data file from node/data/seed. Never overwrites an existing file.
export const ensureDataFiles = (dataDir, seedDir) => {
    fs.mkdirSync(dataDir, { recursive: true });
    for (const file of getGameFilesToCopy()) {
        try {
            fs.copyFileSync(path.join(seedDir, file), path.join(dataDir, file), fs.constants.COPYFILE_EXCL);
            console.log(`Created ${file} from seed.`);
        } catch (err) {
            if (err.code === "ENOENT") throw new Error(`Missing seed file ${path.join(seedDir, file)}; restore it from git.`);
            if (err.code !== "EEXIST") throw err;
        }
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
