import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { loadConfig } from "./config/env.js";
import { createProductionApp } from "./production.js";

loadDotenv({ path: resolve(process.cwd(), "../.env") });
const config = loadConfig();
const app = createProductionApp();
app.listen(config.PORT, () => {
  console.log(`PAMASAHE API listening on port ${config.PORT}.`);
});
