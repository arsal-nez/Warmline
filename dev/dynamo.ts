/**
 * Local DynamoDB for the dev harness. Spins up the real `amazon/dynamodb-local`
 * image (same faithful conditional/transactional semantics the tests rely on),
 * creates the Warmline single table, and seeds a small demo scenario so the PWA
 * has stock to show the moment it loads. DEV ONLY — requires Docker running.
 */
import {
  CreateTableCommand,
  DynamoDBClient,
  UpdateTimeToLiveCommand,
} from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import {
  type Bundle,
  type Need,
  bundleKey,
  needKey,
  pointKey,
  shelterKey,
} from "@warmline/shared";
import { GenericContainer, type StartedTestContainer, Wait } from "testcontainers";

const IMAGE = "amazon/dynamodb-local:2.5.2";

export interface LocalDynamo {
  doc: DynamoDBDocumentClient;
  tableName: string;
  endpoint: string;
  stop: () => Promise<void>;
}

export const DEMO_POINT_ID = "demo-point";
export const DEMO_SHELTER_ID = "demo-shelter";

async function createTable(client: DynamoDBClient, tableName: string): Promise<void> {
  await client.send(
    new CreateTableCommand({
      TableName: tableName,
      BillingMode: "PAY_PER_REQUEST",
      AttributeDefinitions: [
        { AttributeName: "pk", AttributeType: "S" },
        { AttributeName: "sk", AttributeType: "S" },
        { AttributeName: "gsi1pk", AttributeType: "S" },
        { AttributeName: "gsi1sk", AttributeType: "S" },
      ],
      KeySchema: [
        { AttributeName: "pk", KeyType: "HASH" },
        { AttributeName: "sk", KeyType: "RANGE" },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: "gsi1",
          KeySchema: [
            { AttributeName: "gsi1pk", KeyType: "HASH" },
            { AttributeName: "gsi1sk", KeyType: "RANGE" },
          ],
          Projection: { ProjectionType: "ALL" },
        },
      ],
      StreamSpecification: { StreamEnabled: true, StreamViewType: "NEW_AND_OLD_IMAGES" },
    }),
  );
  try {
    await client.send(
      new UpdateTimeToLiveCommand({
        TableName: tableName,
        TimeToLiveSpecification: { Enabled: true, AttributeName: "ttl" },
      }),
    );
  } catch {
    /* some image versions no-op this; ignore */
  }
}

async function seed(doc: DynamoDBDocumentClient, tableName: string): Promise<void> {
  const now = new Date().toISOString();
  const put = (item: Record<string, unknown>) =>
    doc.send(new PutCommand({ TableName: tableName, Item: item }));

  // Collection point + stock (all AVAILABLE so runners can contend for them).
  await put({ ...pointKey(DEMO_POINT_ID), name: "Downtown Collection", geo: { lat: 40.7128, lng: -74.006 } });
  const bundles: Bundle[] = [
    { pointId: DEMO_POINT_ID, bundleId: "b1", type: "adult-jacket", count: 4, condition: "good", version: 0, claimStatus: "AVAILABLE", updatedAt: now },
    { pointId: DEMO_POINT_ID, bundleId: "b2", type: "adult-blanket", count: 6, condition: "new", version: 0, claimStatus: "AVAILABLE", updatedAt: now },
    { pointId: DEMO_POINT_ID, bundleId: "b3", type: "sleeping-bag", count: 2, condition: "worn", version: 0, claimStatus: "AVAILABLE", updatedAt: now },
  ];
  for (const b of bundles) await put({ ...bundleKey(b.pointId, b.bundleId), ...b });

  // Shelter + open needs.
  await put({ ...shelterKey(DEMO_SHELTER_ID), name: "Riverside Shelter", geo: { lat: 40.72, lng: -74.01 } });
  const needs: Need[] = [
    { shelterId: DEMO_SHELTER_ID, needId: "n1", type: "adult-blanket", qty: 10, urgency: "high", version: 0, status: "OPEN", updatedAt: now },
    { shelterId: DEMO_SHELTER_ID, needId: "n2", type: "adult-jacket", qty: 5, urgency: "critical", version: 0, status: "OPEN", updatedAt: now },
  ];
  for (const n of needs) await put({ ...needKey(n.shelterId, n.needId), ...n });
}

/** Start DynamoDB Local, create the table, and seed the demo scenario. */
export async function startLocalDynamo(tableName = "WarmlineDev"): Promise<LocalDynamo> {
  let container: StartedTestContainer;
  try {
    container = await new GenericContainer(IMAGE)
      .withExposedPorts(8000)
      .withCommand(["-jar", "DynamoDBLocal.jar", "-inMemory", "-sharedDb"])
      .withWaitStrategy(Wait.forListeningPorts())
      .start();
  } catch (err) {
    throw new Error(
      "Could not start DynamoDB Local — is Docker running? Start Docker Desktop and retry. " +
        "Original error: " +
        (err instanceof Error ? err.message : String(err)),
    );
  }

  const endpoint = `http://${container.getHost()}:${container.getMappedPort(8000)}`;
  const client = new DynamoDBClient({
    endpoint,
    region: "us-east-1",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  });
  const doc = DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true },
  });

  await createTable(client, tableName);
  await seed(doc, tableName);

  return {
    doc,
    tableName,
    endpoint,
    stop: async () => {
      client.destroy();
      await container.stop();
    },
  };
}
