// Guard for the baselines themselves (V2-S11 review S1): a baseline that is one flat colour proves nothing
// (it is what a story that renders into a hidden element looks like). Every baseline must have some content,
// and every story must have both of its baselines.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { test, expect } = require("@playwright/test");

const dir = path.join(__dirname, "__screenshots__");
const indexPath = path.join(__dirname, "..", "storybook-static", "index.json");

// The number of distinct byte values in the decompressed pixel data. A flat image filters to almost all zeros (a handful of values);
// any drawn screen has dozens. No image library needed.
function distinctValues(file) {
  const png = fs.readFileSync(file);
  const chunks = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    if (png.toString("ascii", at + 4, at + 8) === "IDAT") chunks.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  return new Set(zlib.inflateSync(Buffer.concat(chunks))).size;
}

const MIN_DISTINCT = 16;

test("the checker itself: a flat image is rejected and a drawn one is not", () => {
  const flat = zlib.deflateSync(Buffer.alloc(4000));
  const drawn = zlib.deflateSync(Buffer.from(Array.from({ length: 4000 }, (_, i) => (i * 7) % 200)));
  const write = (name, data) => {
    const body = Buffer.concat([Buffer.from("IDAT"), data]);
    const head = Buffer.alloc(4); head.writeUInt32BE(data.length);
    const file = path.join(require("os").tmpdir(), name);
    fs.writeFileSync(file, Buffer.concat([Buffer.alloc(8), head, body, Buffer.alloc(4)]));
    return file;
  };
  expect(distinctValues(write("rpgpt-flat.png", flat))).toBeLessThan(MIN_DISTINCT);
  expect(distinctValues(write("rpgpt-drawn.png", drawn))).toBeGreaterThanOrEqual(MIN_DISTINCT);
});

test("no baseline is a blank image, and every story has a baseline at both widths", ({}, testInfo) => {
  test.skip(["all", "changed"].includes(testInfo.config.updateSnapshots), "baselines are being rewritten by this run: the next `npm run test:visual` checks them");
  test.skip(!fs.existsSync(dir) || !fs.existsSync(indexPath), "no baselines yet: run `npm run test:visual:update`");
  const stories = Object.values(JSON.parse(fs.readFileSync(indexPath, "utf8")).entries).filter((e) => e.type === "story");
  const missing = [];
  const blank = [];
  for (const story of stories) {
    for (const width of ["desktop", "phone", ...(story.id.startsWith("screens-story-view--") ? ["narrow"] : [])]) {
      const file = path.join(dir, `${story.id}--${width}.png`);
      if (!fs.existsSync(file)) missing.push(path.basename(file));
      else if (distinctValues(file) < MIN_DISTINCT) blank.push(path.basename(file));
    }
  }
  expect({ missing, blank }).toEqual({ missing: [], blank: [] });
});
