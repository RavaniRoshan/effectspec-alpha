import { runBench } from "./run.js";

const outIndex = process.argv.indexOf("--out");
const outDir = outIndex === -1 ? ".effectspec/bench" : (process.argv[outIndex + 1] ?? ".effectspec/bench");
const result = await runBench({ outDir });
process.stdout.write(JSON.stringify(result.summary, null, 2) + "\n");
