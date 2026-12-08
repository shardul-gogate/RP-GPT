import { createApp } from "./app.js";
import { ensureDataFiles } from "./utils/fileHelpers.js";
import { DataDir, SeedDir } from "./utils/constants.js";

ensureDataFiles(DataDir, SeedDir);

const app = createApp();

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Node server listening on port http://localhost:${PORT}`));
