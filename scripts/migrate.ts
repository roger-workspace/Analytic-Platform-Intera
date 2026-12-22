import pg from "pg";
import { host, settings } from "./local";
import { migrate } from "./migrations";
const client = new pg.Client({
  connectionString: "postgres://postgres:" + settings().db + "@" + host,
});
await client.connect();
try {
  await migrate(client);
} finally {
  await client.end();
}
