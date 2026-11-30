import { Aws, RemovalPolicy } from 'aws-cdk-lib';
import { AccessLogFormat } from 'aws-cdk-lib/aws-apigateway';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpServiceDiscoveryIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as logs from 'aws-cdk-lib/aws-logs';
import type * as servicediscovery from 'aws-cdk-lib/aws-servicediscovery';
import { Construct } from 'constructs';
import type { StageConfig } from '../config';

export interface HttpApiProps {
  readonly config: StageConfig;
  readonly vpc: ec2.IVpc;
  readonly linkSecurityGroup: ec2.ISecurityGroup;
  readonly cloudMapService: servicediscovery.IService;
  readonly logRetention: logs.RetentionDays;
}

/**
 * API Gateway HTTP API in front of the task. The VPC link is the only path into the task's security
 * group; it costs nothing per hour, which is why it stands in for a load balancer here.
 */
export class HttpApi extends Construct {
  readonly api: apigwv2.HttpApi;
  readonly accessLogGroup: logs.LogGroup;
  /** Host of the default endpoint, for use as a CloudFront origin. */
  readonly domainName: string;

  constructor(scope: Construct, id: string, props: HttpApiProps) {
    super(scope, id);
    const { config } = props;

    const vpcLink = new apigwv2.VpcLink(this, 'VpcLink', {
      vpc: props.vpc,
      vpcLinkName: `ascend-${config.stage}`,
      subnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroups: [props.linkSecurityGroup],
    });

    this.api = new apigwv2.HttpApi(this, 'Api', {
      apiName: `ascend-${config.stage}`,
      description: `Ascend ${config.stage}: private integration with the API task`,
      createDefaultStage: false,
    });

    // Only the API prefix is routed; anything else is answered by API Gateway with a 404.
    this.api.addRoutes({
      path: '/api/{proxy+}',
      methods: [apigwv2.HttpMethod.ANY],
      integration: new HttpServiceDiscoveryIntegration('Task', props.cloudMapService, {
        vpcLink,
        // The API logs and answers with this id (`X-Request-Id`), so a line of its log can be matched
        // with the access log below. Overwritten, so a caller cannot choose the id.
        parameterMapping: new apigwv2.ParameterMapping().overwriteHeader(
          'x-request-id',
          apigwv2.MappingValue.contextVariable('requestId'),
        ),
      }),
    });

    this.accessLogGroup = new logs.LogGroup(this, 'AccessLogs', {
      logGroupName: `/ascend/${config.stage}/http-api`,
      retention: props.logRetention,
      removalPolicy: config.retainData ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    new apigwv2.HttpStage(this, 'Stage', {
      httpApi: this.api,
      stageName: '$default',
      autoDeploy: true,
      throttle: config.api.throttle,
      accessLogSettings: {
        destination: new apigwv2.LogGroupLogDestination(this.accessLogGroup),
        // No query string, cookies or headers: nothing sensitive reaches the log.
        format: AccessLogFormat.custom(
          JSON.stringify({
            requestId: '$context.requestId',
            time: '$context.requestTime',
            ip: '$context.identity.sourceIp',
            method: '$context.httpMethod',
            path: '$context.path',
            status: '$context.status',
            latencyMs: '$context.responseLatency',
            integrationLatencyMs: '$context.integrationLatency',
            integrationError: '$context.integrationErrorMessage',
          }),
        ),
      },
    });

    this.domainName = `${this.api.apiId}.execute-api.${Aws.REGION}.${Aws.URL_SUFFIX}`;
  }
}
