/**
 * Private S3 bucket for donation and delivery-proof photos. Uploaded via
 * presigned PUT (the photo never passes through Lambda). Locked down: no public
 * access, SSL enforced, SSE, short-lived objects, CORS scoped to the app.
 */
import { Duration, RemovalPolicy } from "aws-cdk-lib";
import * as s3 from "aws-cdk-lib/aws-s3";
import { Construct } from "constructs";

export interface WarmlinePhotosProps {
  /** Tighten to the app origin in production. */
  allowedOrigins?: string[];
  removalPolicy?: RemovalPolicy;
}

export class WarmlinePhotos extends Construct {
  readonly bucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: WarmlinePhotosProps = {}) {
    super(scope, id);

    const removalPolicy = props.removalPolicy ?? RemovalPolicy.DESTROY;

    this.bucket = new s3.Bucket(this, "Bucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      cors: [
        {
          allowedMethods: [s3.HttpMethods.PUT, s3.HttpMethods.GET],
          allowedOrigins: props.allowedOrigins ?? ["*"],
          allowedHeaders: ["*"],
          maxAge: 3000,
        },
      ],
      lifecycleRules: [{ expiration: Duration.days(30) }],
      removalPolicy,
      autoDeleteObjects: removalPolicy === RemovalPolicy.DESTROY,
    });
  }
}
