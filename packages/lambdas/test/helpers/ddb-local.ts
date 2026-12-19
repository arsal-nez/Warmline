/**
 * DynamoDB Local test harness.
 *
 * The whole correctness story of Warmline rests on DynamoDB's conditional and
 * transactional write semantics, so the tests run against the *real* AWS
 * DynamoDB Local image (faithful `ConditionalCheckFailedException`,
 * `TransactWriteItems` + `ClientRequestToken` idempotency), not a hand-rolled
 * mock. We use testcontainers to manage the container lifecycle.
 *
 * Requires Docker to be running. If it is not, `startLocalDynamo` throws with a
 * clear message so the failure is obvious rather than mysterious.
 */
import {
  CreateTableCommand,
  DynamoDBClient,
  UpdateTimeToLiveCommand,
} from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { GenericContainer, type StartedTestContainer, Wait } from "testcontainers";

export interface LocalDynamo {
  client: DynamoDBClient;
  doc: DynamoDBDocumentClient;
  tableName: string;
  endpoint: string;
  stop: () => Promise<void>;
}

const IMAGE = "amazon/dynamodb-local:2.5.2";

/**
 * Start a DynamoDB Local container and create the Warmline single table
 * (pk/sk + gsi1, streams on NEW_AND_OLD_IMAGES, TTL on `ttl`).
 */
export async function startLocalDynamo(
  tableName = "WarmlineTest",
): Promise<LocalDynamo> {
  let container: StartedTestContainer;
  try {
    container = await new GenericContainer(IMAGE)
      .withExposedPorts(8000)
      .withCommand(["-jar", "DynamoDBLocal.jar", "-inMemory", "-sharedDb"])
      .withWaitStrategy(Wait.forListeningPorts())
      .start();
  } catch (err) {
    throw new Error(
      "Could not start DynamoDB Local — is Docker running? " +
        "Start Docker Desktop and retry. Original error: " +
        (err instanceof Error ? err.message : String(err)),
    );
  }

  const endpoint = `http://${container.getHost()}:${container.getMappedPort(8000)}`;
  const client = new DynamoDBClient({
    endpoint,
    region: "us-east-1",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  });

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
      StreamSpecification: {
        StreamEnabled: true,
        StreamViewType: "NEW_AND_OLD_IMAGES",
      },
    }),
  );

  // DynamoDB Local accepts UpdateTimeToLive but does not actually expire items;
  // that is fine — reservation expiry is also enforced by a sweep in prod.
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

  const doc = DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true },
  });

  return {
    client,
    doc,
    tableName,
    endpoint,
    stop: async () => {
      client.destroy();
      await container.stop();
    },
  };
}
