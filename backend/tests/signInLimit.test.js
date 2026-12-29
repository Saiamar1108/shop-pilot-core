const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startApi } = require("./helpers");

const DEMO = { email: "demo@shoppilot.ai", password: "Demo@123" };
let api;
before(async () => {
  api = await startApi();
});
after(() => api?.stop());

const signIn = async (ip, body) => (await api.request("POST", "/auth/login", { ip, body })).status;

test("a roomful of people on one wifi can all open the demo shop", async () => {
  for (let person = 0; person < 25; person += 1) {
    assert.equal(await signIn("10.1.0.1", DEMO), 200, `person ${person + 1}`);
  }
});

test("wrong passwords for one account are still limited", async () => {
  await api.createShop("Guessed Shop"); // owner1@example.com
  const guess = { email: "owner1@example.com", password: "Wrong@123" };
  for (let tries = 0; tries < 5; tries += 1) assert.equal(await signIn("10.1.0.2", guess), 401);
  assert.equal(await signIn("10.1.0.2", guess), 429);
  assert.equal(await signIn("10.1.0.2", { ...guess, email: " OWNER1@example.com " }), 429);
});

test("one person's mistakes do not block the others on the same wifi", async () => {
  for (let tries = 0; tries < 6; tries += 1) {
    await signIn("10.1.0.3", { email: "typo@example.com", password: "Wrong@123" });
  }
  assert.equal(await signIn("10.1.0.3", DEMO), 200);
});

test("trying one password on many accounts is limited too", async () => {
  const replies = [];
  for (let account = 0; account < 40; account += 1) {
    replies.push(
      await signIn("10.1.0.4", { email: `someone${account}@example.com`, password: "Wrong@123" }),
    );
  }
  assert.equal(replies[29], 401);
  assert.equal(replies[39], 429);
});

test("wrong guesses never lock the shared demo shop", async () => {
  for (let person = 0; person < 12; person += 1) {
    await signIn(`10.1.1.${person}`, { ...DEMO, password: "Wrong@123" });
  }
  assert.equal(await signIn("10.1.0.5", DEMO), 200);
});

test("an ordinary account still locks after wrong passwords from anywhere", async () => {
  await api.createShop("Locked Shop"); // owner2@example.com
  const right = { email: "owner2@example.com", password: "Passw0rd!" };
  for (let tries = 0; tries < 5; tries += 1) {
    await signIn(`10.1.2.${tries}`, { ...right, password: "Wrong@123" });
  }
  assert.equal(await signIn("10.1.2.99", right), 423);
});

test("several people on one wifi can each create a shop", async () => {
  for (let person = 0; person < 12; person += 1) {
    const reply = await api.request("POST", "/auth/register", {
      ip: "10.1.0.6",
      body: {
        name: "New",
        email: `new${person}@example.com`,
        password: "Passw0rd!",
        shopName: `New ${person}`,
      },
    });
    assert.equal(reply.status, 201, `person ${person + 1}`);
  }
});

test("nobody can put a PIN on the shared demo shop", async () => {
  const demo = await api.login(DEMO.email, DEMO.password);
  const reply = await demo("POST", "/auth/lock/setup", { pin: "1234", confirmPin: "1234" });
  assert.equal(reply.status, 403);
  assert.equal((await demo("GET", "/auth/me")).body.data.user.dashboardLockEnabled, false);
});
