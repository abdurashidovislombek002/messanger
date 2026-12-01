import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const isWindows = process.platform === "win32";
const npx = isWindows ? "npx.cmd" : "npx";
const npm = isWindows ? "npm.cmd" : "npm";
const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const backendDir = join(root, "backend");
const frontendDir = join(root, "frontend");

const PG_PORT = 55434;
const API_PORT = 3000;
const APP_PORT = 5173;

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", shell: isWindows, ...options });
    child.on("error", reject);
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

function start(command, args, options) {
  return spawn(command, args, { stdio: "inherit", shell: isWindows, ...options });
}

function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (isWindows) {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill("SIGTERM");
  }
}

async function waitFor(url, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function findPostgresBin() {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  const candidates = [];
  if (isWindows) {
    for (const base of ["C:\\Program Files\\PostgreSQL", "C:\\Program Files (x86)\\PostgreSQL"]) {
      if (!existsSync(base)) continue;
      for (const version of readdirSync(base).sort().reverse()) {
        candidates.push(join(base, version, "bin"));
      }
    }
  } else {
    candidates.push("/usr/lib/postgresql", "/usr/local/pgsql", "/opt/homebrew/opt/postgresql");
  }
  return (
    candidates.find((candidate) =>
      existsSync(join(candidate, isWindows ? "pg_ctl.exe" : "pg_ctl"))
    ) ?? null
  );
}

async function main() {
  const externalUrl = process.env.E2E_DATABASE_URL;
  let pgBin = null;
  let dataDir = null;
  let ownsDatabase = false;
  let backend = null;
  let frontend = null;

  const mediaDir = mkdtempSync(join(tmpdir(), "messenger-e2e-media-"));
  const env = { ...process.env };

  if (!externalUrl) {
    pgBin = findPostgresBin();
    if (!pgBin) {
      throw new Error(
        "PostgreSQL was not found. Set E2E_DATABASE_URL to a running database or PG_BIN to a PostgreSQL bin directory."
      );
    }
    dataDir = mkdtempSync(join(tmpdir(), "messenger-e2e-pg-"));
    const exe = (name) => join(pgBin, isWindows ? `${name}.exe` : name);

    let code = await run(
      exe("initdb"),
      ["-D", dataDir, "-U", "messenger", "--auth=trust", "--encoding=UTF8", "--locale=C"],
      { env, shell: false }
    );
    if (code !== 0) throw new Error("initdb failed");

    code = await run(
      exe("pg_ctl"),
      [
        "-D",
        dataDir,
        "-o",
        `-p ${PG_PORT} -h 127.0.0.1`,
        "-l",
        join(dataDir, "server.log"),
        "-w",
        "start"
      ],
      { env, shell: false }
    );
    if (code !== 0) throw new Error("pg_ctl start failed");

    code = await run(
      exe("createdb"),
      ["-h", "127.0.0.1", "-p", String(PG_PORT), "-U", "messenger", "messenger_e2e"],
      { env, shell: false }
    );
    if (code !== 0) throw new Error("createdb failed");

    env.DATABASE_URL = `postgresql://messenger@127.0.0.1:${PG_PORT}/messenger_e2e?schema=public`;
    ownsDatabase = true;
  } else {
    env.DATABASE_URL = externalUrl;
  }

  env.NODE_ENV = "test";
  env.PORT = String(API_PORT);
  env.CORS_ORIGIN = `http://127.0.0.1:${APP_PORT},http://localhost:${APP_PORT}`;
  env.JWT_ACCESS_SECRET ??= "e2e-access-secret-long-enough";
  env.JWT_REFRESH_SECRET ??= "e2e-refresh-secret-long-enough";
  env.MEDIA_SIGNING_SECRET ??= "e2e-media-secret-long-enough";
  env.MEDIA_DIR = mediaDir;

  try {
    let code = await run(npm, ["run", "build"], { cwd: backendDir, env });
    if (code !== 0) throw new Error("backend build failed");

    code = await run(npx, ["prisma", "migrate", "deploy"], { cwd: backendDir, env });
    if (code !== 0) throw new Error("database migration failed");

    backend = start(process.execPath, ["dist/server.js"], {
      cwd: backendDir,
      env,
      shell: false
    });
    frontend = start(
      npm,
      ["run", "dev", "--", "--port", String(APP_PORT), "--strictPort", "--host", "127.0.0.1"],
      {
        cwd: frontendDir,
        env: { ...process.env, VITE_API_URL: `http://127.0.0.1:${API_PORT}` }
      }
    );

    await waitFor(`http://127.0.0.1:${API_PORT}/health`);
    await waitFor(`http://127.0.0.1:${APP_PORT}`);

    const testCode = await run(npx, ["playwright", "test"], {
      cwd: here,
      env: { ...process.env, E2E_BASE_URL: `http://127.0.0.1:${APP_PORT}` }
    });
    process.exitCode = testCode;
  } finally {
    killTree(backend);
    killTree(frontend);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    rmSync(mediaDir, { recursive: true, force: true });
    if (ownsDatabase && pgBin && dataDir) {
      const exe = (name) => join(pgBin, isWindows ? `${name}.exe` : name);
      await run(
        exe("pg_ctl"),
        ["-D", dataDir, "-m", "fast", "-w", "stop"],
        { env, shell: false }
      );
      rmSync(dataDir, { recursive: true, force: true });
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
