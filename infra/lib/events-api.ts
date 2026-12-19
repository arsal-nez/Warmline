/**
 * AppSync Events API — serverless WebSockets that broadcast stock, claim, need,
 * and run changes to every subscribed client in ~1s.
 *
 * Lambdas publish with an API key (server side); browser clients connect and
 * subscribe with their Cognito identity. Channels: point/{id}, shelter/{id},
 * run/{id}, org/dashboard — all under the default namespace.
 */
import { CfnApi, CfnApiKey, CfnChannelNamespace } from "aws-cdk-lib/aws-appsync";
import { Construct } from "constructs";

export interface WarmlineEventsApiProps {
  userPoolId: string;
  region: string;
}

export class WarmlineEventsApi extends Construct {
  readonly api: CfnApi;
  readonly apiKey: string;

  constructor(scope: Construct, id: string, props: WarmlineEventsApiProps) {
    super(scope, id);

    const apiKeyProvider = { authType: "API_KEY" };
    const cognitoProvider = {
      authType: "AMAZON_COGNITO_USER_POOLS",
      cognitoConfig: {
        userPoolId: props.userPoolId,
        awsRegion: props.region,
      },
    };

    this.api = new CfnApi(this, "EventsApi", {
      name: "warmline-events",
      eventConfig: {
        authProviders: [apiKeyProvider, cognitoProvider],
        connectionAuthModes: [{ authType: "API_KEY" }, { authType: "AMAZON_COGNITO_USER_POOLS" }],
        defaultPublishAuthModes: [{ authType: "API_KEY" }, { authType: "AMAZON_COGNITO_USER_POOLS" }],
        defaultSubscribeAuthModes: [
          { authType: "API_KEY" },
          { authType: "AMAZON_COGNITO_USER_POOLS" },
        ],
      },
    });

    // A single default namespace carries all channels (point/*, shelter/*, ...).
    new CfnChannelNamespace(this, "DefaultNamespace", {
      apiId: this.api.attrApiId,
      name: "default",
    });

    const key = new CfnApiKey(this, "PublishKey", {
      apiId: this.api.attrApiId,
      description: "Server-side publish key for Warmline Lambdas",
    });
    this.apiKey = key.attrApiKey;
  }

  /** HTTPS endpoint for publishing events (POST {endpoint}/event). */
  get httpEndpoint(): string {
    return `https://${this.api.getAtt("Dns.Http").toString()}`;
  }

  /** Realtime endpoint for client WebSocket subscriptions. */
  get realtimeEndpoint(): string {
    return `wss://${this.api.getAtt("Dns.Realtime").toString()}`;
  }
}
