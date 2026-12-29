const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { backendDir } = require("./helpers");

// Empty values, unlike missing ones, are not filled in from a developer's .env file.
function loadConfig(overrides) {
  return spawnSync(process.execPath, ["-e", 'require("./config/env")'], {
    cwd: backendDir,
    encoding: "utf8",
    env: { ...process.env, JWT_ACCESS_SECRET: "", JWT_REFRESH_SECRET: "", ...overrides },
  });
}

const goodSecrets = {
  JWT_ACCESS_SECRET: "a-real-secret",
  JWT_REFRESH_SECRET: "another-real-secret",
};

test("production refuses to start when a login secret is missing", () => {
  for (const name of Object.keys(goodSecrets)) {
    const result = loadConfig({ NODE_ENV: "production", ...goodSecrets, [name]: "" });

    assert.notEqual(result.status, 0, `${name} was not required`);
    assert.match(result.stderr, new RegExp(`${name} must be set`));
  }
});

test("production refuses secrets that are published in this repository", () => {
  for (const secret of ["dev-access-secret-change-me", "change-this-access-secret-in-production"]) {
    const result = loadConfig({
      NODE_ENV: "production",
      ...goodSecrets,
      JWT_ACCESS_SECRET: secret,
    });

    assert.notEqual(result.status, 0, `${secret} was accepted`);
    assert.match(result.stderr, /JWT_ACCESS_SECRET must be set/);
  }
});

test("production starts with private secrets", () => {
  const result = loadConfig({ NODE_ENV: "production", ...goodSecrets });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
});

test("development still starts without secrets, with a warning", () => {
  const result = loadConfig({ NODE_ENV: "development" });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /JWT_ACCESS_SECRET.*JWT_REFRESH_SECRET/);
});
