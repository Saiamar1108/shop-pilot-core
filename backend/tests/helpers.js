const path = require("node:path");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { MongoMemoryServer } = require("mongodb-memory-server");

const backendDir = path.resolve(__dirname, "..");

function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// Runs the real server.js against a throwaway MongoDB. `prepare` can fill the
// database first, to stand in for one that an older version left behind.
async function startApi({ prepare, env = {} } = {}) {
  const mongo = await MongoMemoryServer.create();
  await prepare?.(mongo.getUri("shoppilot-test"));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  let output = "";

  const server = spawn(process.execPath, ["server.js"], {
    cwd: backendDir,
    env: {
      ...process.env,
      NODE_ENV: "test",
      PORT: String(port),
      MONGODB_URI: mongo.getUri("shoppilot-test"),
      JWT_ACCESS_SECRET: "test-access-secret",
      JWT_REFRESH_SECRET: "test-refresh-secret",
      TAX_RATE: "",
      DEMO_PHONE: "",
      DEMO_UPI_ID: "",
      ...env,
    },
  });
  server.stdout.on("data", (chunk) => (output += chunk));
  server.stderr.on("data", (chunk) => (output += chunk));

  async function stop() {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    if (server.exitCode === null && server.kill()) await exited;
    await mongo.stop();
  }

  const deadline = Date.now() + 30000;
  for (;;) {
    const health = await fetch(`${baseUrl}/health`)
      .then((response) => response.json())
      .catch(() => null);
    if (health?.database === "connected") break;
    if (server.exitCode !== null || Date.now() > deadline) {
      await stop();
      throw new Error(`API did not start:\n${output}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  let shopCount = 0;

  async function request(method, url, { token, body, ip = "10.0.0.1" } = {}) {
    const response = await fetch(baseUrl + url, {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": ip,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: await response.json() };
  }

  // Registers a new shop and returns helpers that act as its owner.
  async function createShop(name) {
    shopCount += 1;
    const registered = await request("POST", "/auth/register", {
      ip: `10.0.1.${shopCount}`, // sign-ups are rate limited per IP
      body: {
        name,
        email: `owner${shopCount}@example.com`,
        password: "Passw0rd!",
        shopName: name,
      },
    });
    if (registered.status !== 201) throw new Error(JSON.stringify(registered));

    const token = registered.body.data.accessToken;
    const as = (method, url, body) => request(method, url, { token, body });
    const created = async (url, body) => {
      const response = await as("POST", url, body);
      if (response.status !== 201) throw new Error(JSON.stringify(response));
      return response.body.data;
    };

    return {
      id: registered.body.data.shop.id,
      request: as,
      addProduct: (fields) =>
        created("/products", {
          category: "Grocery",
          stock: 100,
          price: 100,
          costPrice: 60,
          ...fields,
        }),
      addCustomer: () =>
        created("/customers", { name: "Asha", email: "asha@example.com", phone: "9876543210" }),
      addInvoice: (customer, product, quantity = 1) =>
        created("/invoices", {
          customer: customer._id,
          lineItems: [{ product: product._id, quantity }],
        }),
      findProduct: async (id) =>
        (await as("GET", "/products")).body.data.find((product) => product._id === id),
      findInvoice: async (id) =>
        (await as("GET", "/invoices")).body.data.find((invoice) => invoice._id === id),
    };
  }

  // Returns a request function that acts as an existing account.
  async function login(email, password) {
    const response = await request("POST", "/auth/login", {
      ip: "10.0.2.1",
      body: { email, password },
    });
    if (response.status !== 200) throw new Error(JSON.stringify(response));
    return (method, url, body) =>
      request(method, url, { token: response.body.data.accessToken, body });
  }

  const mongoUri = mongo.getUri("shoppilot-test");
  return { createShop, login, request, stop, mongoUri };
}

module.exports = { backendDir, startApi };
