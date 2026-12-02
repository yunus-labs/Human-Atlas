import { spawnSync } from "node:child_process";

const candidates = process.env.PYTHON ? [process.env.PYTHON] :
  process.platform === "win32" ? ["python", "py", "python3"] : ["python3", "python"];
const python = candidates.find(cmd =>
  spawnSync(cmd, ["-c", "import sys; sys.exit(sys.version_info < (3, 9))"], { stdio: "ignore" }).status === 0
);
if (!python) {
  console.error("Install Python 3.9+ with NumPy and SciPy, or set PYTHON to its executable path.");
  process.exit(1);
}
const steps = [
  ["build-catalog.py"], ["enrich-catalog.py"], ["build-female-atlas.py"],
  ["build-female-overview.mjs"], ["build-female-overview.mjs", "catalog"],
  ["compress-models.mjs"], ["bundle-female-overviews.py"]
];
for (const [script, ...args] of steps) {
  const isPython = script.endsWith(".py");
  const result = spawnSync(isPython ? python : process.execPath,
    [...(isPython ? ["-X", "utf8"] : []), "scripts/" + script, ...args], { stdio: "inherit" });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exit(result.status ?? 1);
}
