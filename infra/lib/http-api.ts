/**
 * HTTP API (API Gateway v2) fronting the guarded Lambdas, protected by a
 * Cognito JWT authorizer. This is how the PWA and any authenticated caller
 * reach the write path — never DynamoDB directly.
 */
import {
  CorsHttpMethod,
  HttpApi,
  type HttpMethod,
} from "aws-cdk-lib/aws-apigatewayv2";
import { HttpUserPoolAuthorizer } from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import type { IUserPool, IUserPoolClient } from "aws-cdk-lib/aws-cognito";
import type { IFunction } from "aws-cdk-lib/aws-lambda";
import { Construct } from "constructs";

export interface WarmlineHttpApiProps {
  userPool: IUserPool;
  userPoolClient: IUserPoolClient;
  /** Map of "METHOD /path" -> handler function. */
  routes: Record<string, IFunction>;
  /** Allowed CORS origins. Tighten to the app origin in production. */
  allowedOrigins?: string[];
}

export class WarmlineHttpApi extends Construct {
  readonly api: HttpApi;

  constructor(scope: Construct, id: string, props: WarmlineHttpApiProps) {
    super(scope, id);

    const authorizer = new HttpUserPoolAuthorizer("WarmlineAuthorizer", props.userPool, {
      userPoolClients: [props.userPoolClient],
    });

    this.api = new HttpApi(this, "Api", {
      corsPreflight: {
        allowOrigins: props.allowedOrigins ?? ["*"],
        allowMethods: [CorsHttpMethod.POST, CorsHttpMethod.OPTIONS],
        allowHeaders: ["authorization", "content-type"],
      },
    });

    for (const [route, fn] of Object.entries(props.routes)) {
      const [method, path] = route.split(" ") as [HttpMethod, string];
      this.api.addRoutes({
        path,
        methods: [method],
        integration: new HttpLambdaIntegration(
          `Int${path.replace(/\W/g, "")}`,
          fn,
        ),
        authorizer,
      });
    }
  }

  get url(): string {
    return this.api.apiEndpoint;
  }
}
