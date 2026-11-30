import { describe, expect, it } from 'vitest';
import {
  actionsOf,
  container,
  getAtt,
  logicalId,
  named,
  resourcesOfType,
  stage,
  statementsOfRole,
  synthesize,
  taskDefinition,
} from './helpers';

describe.each(['dev', 'prod'] as const)('API service (%s)', (name) => {
  const s = stage(name);
  const definition = taskDefinition(s, /-api$/);
  const api = container(s, /-api$/);
  const service = s.json.Resources[logicalId(s, 'AWS::ECS::Service')]!.Properties;

  it('is one ARM64 Fargate task with 0.25 vCPU and 0.5 GB', () => {
    expect(definition).toMatchObject({
      Cpu: '256',
      Memory: '512',
      NetworkMode: 'awsvpc',
      RequiresCompatibilities: ['FARGATE'],
      RuntimePlatform: { CpuArchitecture: 'ARM64', OperatingSystemFamily: 'LINUX' },
    });
    expect(service.DesiredCount).toBe(1);
    expect(service.LaunchType).toBe('FARGATE');
  });

  it('rolls back a deployment that does not become healthy, and never drops to zero tasks', () => {
    expect(service.DeploymentConfiguration).toMatchObject({
      DeploymentCircuitBreaker: { Enable: true, Rollback: true },
      MinimumHealthyPercent: 100,
      MaximumPercent: 200,
    });
  });

  it('checks the health endpoint from inside the container', () => {
    expect(api.Command).toEqual(['node', 'dist/main']);
    expect(api.HealthCheck.Command).toEqual(['CMD', 'node', '/app/healthcheck.cjs']);
    expect(api.PortMappings).toEqual([{ ContainerPort: 3200, Protocol: 'tcp' }]);
    expect(api.ReadonlyRootFilesystem).toBe(true);
    expect(container(s, /-migrate$/).ReadonlyRootFilesystem).toBe(true);
  });

  it('builds its image from the Dockerfile as an asset, without an ECR repository of its own', () => {
    s.template.resourceCountIs('AWS::ECR::Repository', 0);
    expect(JSON.stringify(api.Image)).toContain('cdk-hnb659fds-container-assets');
    expect(container(s, /-migrate$/).Image).toEqual(api.Image);
  });

  it('configures the API with the variable names of .env.example', () => {
    const variables = Object.fromEntries(api.Environment.map((v: any) => [v.Name, v.Value]));
    expect(variables).toMatchObject({
      NODE_ENV: 'production',
      API_PORT: '3200',
      STORAGE_DRIVER: 's3',
      SESSION_TTL_DAYS: '30',
      GUEST_TTL_HOURS: '24',
      DATABASE_NAME: 'ascend',
      DATABASE_SSLMODE: 'verify-full',
    });
    expect(variables.WEB_ORIGIN).toEqual({
      'Fn::Join': ['', ['https://', getAtt(logicalId(s, 'AWS::CloudFront::Distribution'), 'DomainName')]],
    });
    expect(variables.STORAGE_BUCKET).toEqual({
      Ref: logicalId(s, 'AWS::S3::Bucket', (p) => p.CorsConfiguration !== undefined),
    });
    expect(named(api.Secrets)).toEqual(['DATABASE_PASSWORD', 'ORIGIN_VERIFY_SECRET']);
  });

  it('provides every variable the API needs in AWS, and none it would ignore', () => {
    const variables = Object.fromEntries(api.Environment.map((v: any) => [v.Name, v.Value]));
    // Read by apps/api/src/config/app-config.ts and modules/storage/storage.config.ts, or by
    // infra/docker/runtime-env.cjs, which composes DATABASE_URL from the DATABASE_* parts.
    expect([...Object.keys(variables), ...named(api.Secrets)].sort()).toEqual([
      'API_PORT',
      'AWS_REGION',
      'COOKIE_SECURE',
      'DATABASE_HOST',
      'DATABASE_NAME',
      'DATABASE_PASSWORD',
      'DATABASE_PORT',
      'DATABASE_SSLMODE',
      'DATABASE_USER',
      'GUEST_TTL_HOURS',
      'MAIL_DRIVER',
      'NODE_ENV',
      'ORIGIN_VERIFY_SECRET',
      'SESSION_TTL_DAYS',
      'STORAGE_BUCKET',
      'STORAGE_DRIVER',
      'TRUST_PROXY_HOPS',
      'WEB_ORIGIN',
    ]);
    expect(variables).toMatchObject({
      AWS_REGION: 'us-east-1',
      COOKIE_SECURE: 'true',
      // CloudFront and API Gateway.
      TRUST_PROXY_HOPS: '2',
      DATABASE_USER: 'ascend_app',
    });
    // The local-disk driver's signing secret has no reader with the S3 driver: no secret is created for it.
    expect(JSON.stringify(s.json.Resources)).not.toContain('STORAGE_SIGNING_SECRET');
    expect(resourcesOfType(s, 'AWS::SecretsManager::Secret')).toHaveLength(4);
  });

  it('lets the task role touch the objects of the uploads bucket, list that bucket, and nothing else', () => {
    const statements = statementsOfRole(s, definition.TaskRoleArn['Fn::GetAtt'][0]);
    const uploads = logicalId(s, 'AWS::S3::Bucket', (p) => p.CorsConfiguration !== undefined);
    const bySid = Object.fromEntries(statements.map((statement) => [statement.Sid, statement]));

    expect(Object.keys(bySid).sort()).toEqual(['UploadsList', 'UploadsObjects']);
    expect(statements.every((statement) => statement.Effect === 'Allow')).toBe(true);
    expect(actionsOf(bySid.UploadsObjects).sort()).toEqual([
      's3:DeleteObject',
      's3:GetObject',
      's3:PutObject',
    ]);
    expect(bySid.UploadsObjects.Resource).toEqual({ 'Fn::Join': ['', [getAtt(uploads, 'Arn'), '/*']] });
    // The orphan sweep lists folders: ListBucket is a bucket action, granted on this bucket's ARN alone.
    expect(actionsOf(bySid.UploadsList)).toEqual(['s3:ListBucket']);
    expect(bySid.UploadsList.Resource).toEqual(getAtt(uploads, 'Arn'));
    // No wildcard action or resource, and nothing that changes the bucket itself.
    const text = JSON.stringify(statements);
    expect(text).not.toMatch(/"s3:\*"|"\*"|s3:(Put|Delete)Bucket|s3:ListAllMyBuckets/);
  });

  it('registers in Cloud Map with SRV records, which carry the port', () => {
    s.template.hasResourceProperties('AWS::ServiceDiscovery::Service', {
      DnsConfig: { DnsRecords: [{ Type: 'SRV', TTL: 10 }] },
    });
    s.template.hasResourceProperties('AWS::ServiceDiscovery::PrivateDnsNamespace', {
      Name: `${name}.ascend.internal`,
    });
    expect(service.ServiceRegistries).toEqual([
      expect.objectContaining({ ContainerName: 'api', ContainerPort: 3200 }),
    ]);
  });
});

describe.each(['dev', 'prod'] as const)('HTTP API (%s)', (name) => {
  const s = stage(name);

  it('reaches the task through the VPC link and Cloud Map', () => {
    s.template.hasResourceProperties('AWS::ApiGatewayV2::Integration', {
      IntegrationType: 'HTTP_PROXY',
      ConnectionType: 'VPC_LINK',
      ConnectionId: { Ref: logicalId(s, 'AWS::ApiGatewayV2::VpcLink') },
      IntegrationUri: getAtt(logicalId(s, 'AWS::ServiceDiscovery::Service'), 'Arn'),
    });
  });

  it('hands its request id to the API, so the two logs can be matched', () => {
    s.template.hasResourceProperties('AWS::ApiGatewayV2::Integration', {
      RequestParameters: { 'overwrite:header.x-request-id': '$context.requestId' },
    });
    const stageProperties = s.json.Resources[logicalId(s, 'AWS::ApiGatewayV2::Stage')]!.Properties;
    expect(stageProperties.AccessLogSettings.Format).toContain('$context.requestId');
  });

  it('routes the API prefix only', () => {
    const routes = resourcesOfType(s, 'AWS::ApiGatewayV2::Route').map(
      ([, route]) => route.Properties.RouteKey,
    );
    expect(routes).toEqual(['ANY /api/{proxy+}']);
  });

  it('throttles and logs at the default stage', () => {
    s.template.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      StageName: '$default',
      AutoDeploy: true,
      DefaultRouteSettings: { ThrottlingRateLimit: 50, ThrottlingBurstLimit: 100 },
    });
    const stageProperties = s.json.Resources[logicalId(s, 'AWS::ApiGatewayV2::Stage')]!.Properties;
    expect(stageProperties.AccessLogSettings.DestinationArn).toBeDefined();
    // Cookies, headers and query strings stay out of the access log.
    expect(stageProperties.AccessLogSettings.Format).not.toMatch(/header|querystring|cookie/i);
  });
});

describe.each(['dev', 'prod'] as const)('observability (%s)', (name) => {
  const s = stage(name);
  const topic = { Ref: logicalId(s, 'AWS::SNS::Topic') };
  const alarms = resourcesOfType(s, 'AWS::CloudWatch::Alarm').map(([, alarm]) => alarm.Properties);
  const alarm = (suffix: string) => alarms.find((a) => a.AlarmName === `ascend-${name}-${suffix}`)!;

  it('sends every alarm to the topic', () => {
    expect(alarms).toHaveLength(3);
    for (const a of alarms) expect(a.AlarmActions).toEqual([topic]);
  });

  it('lets CloudWatch alarms of this stage publish to the topic, and nobody else', () => {
    const statements = s.json.Resources[logicalId(s, 'AWS::SNS::TopicPolicy')]!.Properties.PolicyDocument
      .Statement as Array<Record<string, any>>;
    const allows = statements.filter((statement) => statement.Effect === 'Allow');

    expect(allows).toHaveLength(1);
    expect(allows[0]).toMatchObject({
      Action: 'sns:Publish',
      Principal: { Service: 'cloudwatch.amazonaws.com' },
    });
    expect(JSON.stringify(allows[0]!.Condition.ArnLike['aws:SourceArn'])).toContain(
      `:alarm:ascend-${name}-*`,
    );
  });

  it('alarms on API 5xx', () => {
    expect(alarm('api-5xx')).toMatchObject({
      Namespace: 'AWS/ApiGateway',
      MetricName: '5xx',
      Statistic: 'Sum',
    });
  });

  it('alarms when no task is running, treating silence as a breach', () => {
    expect(alarm('api-no-running-task')).toMatchObject({
      Namespace: 'AWS/ECS',
      Statistic: 'SampleCount',
      ComparisonOperator: 'LessThanThreshold',
      Threshold: 1,
      TreatMissingData: 'breaching',
    });
  });

  it('alarms on database CPU', () => {
    expect(alarm('db-cpu-high')).toMatchObject({
      Namespace: 'AWS/RDS',
      MetricName: 'CPUUtilization',
      Threshold: 80,
    });
  });

  it('gives every log group a retention', () => {
    const groups = resourcesOfType(s, 'AWS::Logs::LogGroup');
    expect(groups.map(([, group]) => group.Properties.LogGroupName).sort()).toEqual([
      `/ascend/${name}/api`,
      `/ascend/${name}/http-api`,
      `/ascend/${name}/migrate`,
      `/aws/rds/instance/ascend-${name}/postgresql`,
    ]);
    for (const [, group] of groups) expect(group.Properties.RetentionInDays).toBe(name === 'prod' ? 90 : 14);
  });

  it('exports what the deploy scripts read', () => {
    for (const output of [
      'SiteUrl',
      'DistributionId',
      'WebBucketName',
      'UploadsBucketName',
      'HttpApiEndpoint',
      'ClusterName',
      'ServiceName',
      'MigrateTaskDefinitionArn',
      'TaskSubnetIds',
      'TaskSecurityGroupId',
      'MigrateLogGroupName',
      'DatabaseEndpoint',
      'DatabaseOwnerSecretArn',
      'DatabaseRuntimeSecretArn',
      'AlarmTopicArn',
    ]) {
      expect(s.json.Outputs[output], output).toBeDefined();
    }
  });
});

describe('optional settings', () => {
  it('starts with zero tasks when asked to, for the first deploy', () => {
    const s = synthesize('dev', { props: { apiDesiredCount: 0 } });
    s.template.hasResourceProperties('AWS::ECS::Service', { DesiredCount: 0 });
  });

  it('creates no SES identity and grants no SES permission by default', () => {
    const s = stage('prod');
    s.template.resourceCountIs('AWS::SES::EmailIdentity', 0);
    expect(JSON.stringify(resourcesOfType(s, 'AWS::IAM::Policy'))).not.toContain('ses:');
    expect(container(s, /-api$/).Environment).toContainEqual({ Name: 'MAIL_DRIVER', Value: 'log' });
  });

  it('verifies the identity and lets the task send from it when mail is configured', () => {
    const s = synthesize('prod', {
      config: { mail: { identity: 'example.com', from: 'Ascend <no-reply@example.com>' } },
    });
    const identity = logicalId(s, 'AWS::SES::EmailIdentity', (p) => p.EmailIdentity === 'example.com');
    const role = taskDefinition(s, /-api$/).TaskRoleArn['Fn::GetAtt'][0];
    const send = statementsOfRole(s, role).filter((statement) =>
      actionsOf(statement).some((action) => action.startsWith('ses:')),
    );

    expect(send).toHaveLength(1);
    expect(actionsOf(send[0]!).sort()).toEqual(['ses:SendEmail', 'ses:SendRawEmail']);
    expect(JSON.stringify(send[0]!.Resource)).toContain(identity);
    expect(container(s, /-api$/).Environment).toEqual(
      expect.arrayContaining([
        { Name: 'MAIL_DRIVER', Value: 'ses' },
        { Name: 'MAIL_FROM', Value: 'Ascend <no-reply@example.com>' },
      ]),
    );
    expect(s.json.Outputs.MailDkimRecord1).toBeDefined();
  });

  it('subscribes the alarm address when one is configured', () => {
    const s = synthesize('prod', { config: { alarmEmail: 'ops@example.com' } });
    s.template.hasResourceProperties('AWS::SNS::Subscription', {
      Protocol: 'email',
      Endpoint: 'ops@example.com',
    });
  });
});
