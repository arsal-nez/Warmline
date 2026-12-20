/**
 * Local Warmline dev entry point. Starts DynamoDB Local (seeded), then the API +
 * SSE server, and keeps running until Ctrl-C. Point the web app at the printed
 * URL (VITE_LOCAL_API). DEV ONLY.
 *
 *   npm run dev:server
 */
import { DEMO_POINT_ID, DEMO_SHELTER_ID, startLocalDynamo } from "./dynamo.js";
import { startServer } from "./server.js";

const PORT = Number(process.env.PORT ?? 8787);

async function main(): Promise<void> {
  console.log("Starting DynamoDB Local (Docker)…");
  const db = await startLocalDynamo();
  console.log(`  DynamoDB Local: ${db.endpoint}  table=${db.tableName}`);

  const { url } = startServer({ doc: db.doc, tableName: db.tableName, port: PORT });
  console.log(`\nWarmline local API + live SSE: ${url}`);
  console.log(`  health:   GET  ${url}/health`);
  console.log(`  stock:    GET  ${url}/events?channel=point/${DEMO_POINT_ID}`);
  console.log(`  needs:    GET  ${url}/events?channel=shelter/${DEMO_SHELTER_ID}`);
  console.log(`  claim:    POST ${url}/claim-bundle  (headers: x-warmline-sub, x-warmline-groups)`);
  console.log(`\nStart the web app with:  VITE_LOCAL_API=${url} npm --workspace web run dev`);
  console.log("Press Ctrl-C to stop.\n");

  const shutdown = async () => {
    console.log("\nShutting down…");
    await db.stop();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

main().catch((err) => {
  console.error("Failed to start local harness:", err);
  process.exit(1);
});
