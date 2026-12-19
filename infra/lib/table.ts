/**
 * The Warmline single table. One table holds every entity (pk/sk), a GSI serves
 * cross-cutting views, Streams emit every change for the Steward loop, and a
 * `ttl` attribute expires stale reservations.
 *
 * Defined as a reusable Construct so it can be instantiated both in the
 * standalone CDK app (for offline `cdk synth` verification) and inside the
 * Amplify Gen 2 backend's escape-hatch stack for the real deploy.
 */
import { RemovalPolicy } from "aws-cdk-lib";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import { Construct } from "constructs";

export interface WarmlineTableProps {
  /** DESTROY for demo/dev; RETAIN in production. */
  removalPolicy?: RemovalPolicy;
}

export class WarmlineTable extends Construct {
  readonly table: dynamodb.Table;

  constructor(scope: Construct, id: string, props: WarmlineTableProps = {}) {
    super(scope, id);

    this.table = new dynamodb.Table(this, "Table", {
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
      timeToLiveAttribute: "ttl",
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      removalPolicy: props.removalPolicy ?? RemovalPolicy.DESTROY,
    });

    this.table.addGlobalSecondaryIndex({
      indexName: "gsi1",
      partitionKey: { name: "gsi1pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "gsi1sk", type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });
  }
}
