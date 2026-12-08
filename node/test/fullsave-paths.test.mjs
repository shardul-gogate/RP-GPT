// Run: node --test node/test   (needs `cd node && npm ci`)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import register from "../routes/fullSave.js";
import { SavedGamesDir, DataDir, SeedDir } from "../utils/constants.js";
import { ensureDataFiles, getGameFilesToCopy } from "../utils/fileHelpers.js";

test("fullsave writes under DataDir regardless of cwd", async () => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "rpgpt-cwd-"));
    const prevCwd = process.cwd();
    const name = `test-cwd-${process.pid}`;
    const saveDir = path.join(SavedGamesDir, name);
    ensureDataFiles(DataDir, SeedDir); // creates only missing files
    process.chdir(cwd);
    const app = express();
    app.use(express.json());
    register(app);
    const server = app.listen(0);
    try {
        const res = await fetch(`http://127.0.0.1:${server.address().port}/api/fullsave`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ gameName: name }),
        });
        assert.equal((await res.json()).ok, true);
        for (const f of getGameFilesToCopy()) assert.ok(fs.existsSync(path.join(saveDir, f)), f);
        assert.equal(fs.existsSync(path.join(cwd, "data")), false, "no stray data dir under cwd");
    } finally {
        server.close();
        process.chdir(prevCwd);
        fs.rmSync(saveDir, { recursive: true, force: true });
        fs.rmSync(cwd, { recursive: true, force: true });
    }
});

test("ensureDataFiles names a missing seed file", () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "rpgpt-seed-"));
    try {
        assert.throws(() => ensureDataFiles(path.join(d, "data"), path.join(d, "seed")), /Missing seed file/);
    } finally {
        fs.rmSync(d, { recursive: true, force: true });
    }
});
