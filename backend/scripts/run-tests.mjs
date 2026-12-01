import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const isWindows = process.platform === "win32";
const npx = isWindows ? "npx.cmd" : "npx";

function run(command, args, env, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env,
      stdio: "inherit",
      shell: isWindows,
      ...options
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

function findPostgresBin() {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  const candidates = [];
  if (isWindows) {
    for (const root of ["C:\\Program Files\\PostgreSQL", "C:\\Program Files (x86)\\PostgreSQL"]) {
      if (!existsSync(root)) continue;
      for (const version of readdirSync(root).sort().reverse()) {
        candidates.push(join(root, version, "bin"));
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
  const externalUrl = process.env.DATABASE_URL;
  let pgBin = null;
  let dataDir = null;
  let port = null;
  let ownsDatabase = false;
  const env = { ...process.env };

  if (!externalUrl) {
    pgBin = findPostgresBin();
    if (!pgBin) {
      console.error(
        "PostgreSQL was not found. Set DATABASE_URL to a running test database or PG_BIN to a PostgreSQL bin directory."
      );
      process.exit(1);
    }
    port = 55433;
    dataDir = mkdtempSync(join(tmpdir(), "messenger-pg-"));
    const exe = (name) => join(pgBin, isWindows ? `${name}.exe` : name);
    console.log(`starting temporary PostgreSQL on port ${port}`);

    let code = await run(
      exe("initdb"),
      ["-D", dataDir, "-U", "messenger", "--auth=trust", "--encoding=UTF8", "--locale=C"],
      env,
      { shell: false }
    );
    if (code !== 0) throw new Error("initdb failed");

    code = await run(
      exe("pg_ctl"),
      [
        "-D",
        dataDir,
        "-o",
        `-p ${port} -h 127.0.0.1`,
        "-l",
        join(dataDir, "server.log"),
        "-w",
        "start"
      ],
      env,
      { shell: false }
    );
    if (code !== 0) throw new Error("pg_ctl start failed");

    code = await run(
      exe("createdb"),
      ["-h", "127.0.0.1", "-p", String(port), "-U", "messenger", "messenger_test"],
      env,
      { shell: false }
    );
    if (code !== 0) throw new Error("createdb failed");

    env.DATABASE_URL = `postgresql://messenger@127.0.0.1:${port}/messenger_test?schema=public`;
    ownsDatabase = true;
  }

  env.NODE_ENV = "test";
  env.JWT_ACCESS_SECRET ??= "vitest-access-secret-long-enough";
  env.JWT_REFRESH_SECRET ??= "vitest-refresh-secret-long-enough";
  env.MEDIA_SIGNING_SECRET ??= "vitest-media-secret-long-enough";
  env.MEDIA_DIR ??= ".test-media";

  try {
    const migrate = await run(npx, ["prisma", "migrate", "deploy"], env);
    if (migrate !== 0) throw new Error("database migration failed");
    const test = await run(npx, ["vitest", "run", ...process.argv.slice(2)], env);
    process.exitCode = test;
  } finally {
    if (ownsDatabase && pgBin && dataDir) {
      const exe = (name) => join(pgBin, isWindows ? `${name}.exe` : name);
      await run(exe("pg_ctl"), ["-D", dataDir, "-m", "fast", "-w", "stop"], env, { shell: false });
      rmSync(dataDir, { recursive: true, force: true });
      rmSync(join(process.cwd(), env.MEDIA_DIR), { recursive: true, force: true });
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
