import { createApp } from "./app.js";
import { ensureDataFiles } from "./utils/fileHelpers.js";
import { recoverJournal } from "./utils/commitFiles.js";
import { DataDir, SeedDir, LiveDir } from "./utils/constants.js";

ensureDataFiles(DataDir, SeedDir);
// A batch that was cut off by a crash is finished (or its leftovers are deleted) before the server answers.
await recoverJournal(LiveDir);

const app = createApp();

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Node server listening on port http://localhost:${PORT}`));
