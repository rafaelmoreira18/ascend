import * as path from 'node:path';
import { Duration, RemovalPolicy, Stack } from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { DockerImageAsset, Platform } from 'aws-cdk-lib/aws-ecr-assets';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import type * as s3 from 'aws-cdk-lib/aws-s3';
import type * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import type * as ses from 'aws-cdk-lib/aws-ses';
import * as servicediscovery from 'aws-cdk-lib/aws-servicediscovery';
import { Construct } from 'constructs';
import { database as db, type StageConfig } from '../config';
import type { Database } from './database';

/** The Docker build context is the repository root, because the image is built from npm workspaces. */
export const repositoryRoot = path.resolve(__dirname, '../../..');

/** Commands understood by the image (see `apps/api/Dockerfile`). */
export const commands = {
  api: ['node', 'dist/main'],
  migrate: ['node', 'dist/database/cli.js', 'migrate'],
  healthCheck: ['CMD', 'node', '/app/healthcheck.cjs'],
} as const;

export interface ApiServiceProps {
  readonly config: StageConfig;
  readonly vpc: ec2.IVpc;
  readonly securityGroup: ec2.ISecurityGroup;
  readonly database: Database;
  readonly uploadsBucket: s3.IBucket;
  /** Shared with CloudFront, so the API can tell requests that skipped the distribution. */
  readonly originVerifySecret: secretsmanager.ISecret;
  readonly mailIdentity?: ses.IEmailIdentity;
  readonly logRetention: logs.RetentionDays;
  readonly desiredCount: number;
}

/**
 * The API on Fargate (one ARM64 task, public address, registered in Cloud Map) and a second task
 * definition that runs migrations with the same image.
 *
 * The two definitions differ in exactly what matters for row level security: the service only ever sees
 * the `ascend_app` password; the owner and admin passwords exist only in the migrate definition.
 */
export class ApiService extends Construct {
  readonly cluster: ecs.Cluster;
  readonly service: ecs.FargateService;
  readonly taskDefinition: ecs.FargateTaskDefinition;
  readonly migrateTaskDefinition: ecs.FargateTaskDefinition;
  readonly logGroup: logs.LogGroup;
  readonly migrateLogGroup: logs.LogGroup;
  readonly cloudMapService: servicediscovery.IService;
  private readonly container: ecs.ContainerDefinition;

  constructor(scope: Construct, id: string, props: ApiServiceProps) {
    super(scope, id);
    const { config, database } = props;
    const logRemoval = config.retainData ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;

    this.cluster = new ecs.Cluster(this, 'Cluster', {
      vpc: props.vpc,
      // Container Insights bills per metric; the alarms here only need the free service metrics.
      containerInsightsV2: ecs.ContainerInsights.DISABLED,
      defaultCloudMapNamespace: {
        name: `${config.stage}.ascend.internal`,
        type: servicediscovery.NamespaceType.DNS_PRIVATE,
      },
    });

    // One asset for both task definitions. It is pushed to the CDK bootstrap repository, so the stack
    // declares no ECR repository of its own.
    const image = ecs.ContainerImage.fromDockerImageAsset(
      new DockerImageAsset(this, 'Image', {
        directory: repositoryRoot,
        file: 'apps/api/Dockerfile',
        platform: Platform.LINUX_ARM64,
      }),
    );

    const runtimePlatform: ecs.RuntimePlatform = {
      cpuArchitecture: ecs.CpuArchitecture.ARM64,
      operatingSystemFamily: ecs.OperatingSystemFamily.LINUX,
    };

    // Shared by both definitions. The image composes the connection URLs from these parts and a
    // password (see infra/docker/runtime-env.cjs), because ECS can inject a secret but not interpolate it.
    const connection = {
      DATABASE_HOST: database.instance.dbInstanceEndpointAddress,
      DATABASE_PORT: String(db.port),
      DATABASE_NAME: db.name,
      DATABASE_SSLMODE: 'verify-full',
    };

    // ---- API -------------------------------------------------------------------------------------
    this.logGroup = new logs.LogGroup(this, 'Logs', {
      logGroupName: `/ascend/${config.stage}/api`,
      retention: props.logRetention,
      removalPolicy: logRemoval,
    });

    this.taskDefinition = new ecs.FargateTaskDefinition(this, 'TaskDefinition', {
      family: `ascend-${config.stage}-api`,
      cpu: config.api.cpu,
      memoryLimitMiB: config.api.memoryMiB,
      runtimePlatform,
    });

    this.container = this.taskDefinition.addContainer('api', {
      image,
      command: [...commands.api],
      essential: true,
      portMappings: [{ containerPort: config.api.port, protocol: ecs.Protocol.TCP }],
      logging: ecs.LogDrivers.awsLogs({ logGroup: this.logGroup, streamPrefix: 'api' }),
      environment: {
        ...connection,
        NODE_ENV: 'production',
        API_PORT: String(config.api.port),
        DATABASE_USER: db.runtimeRole,
        // The S3 and SES clients read it. Fargate sets it too; stating it keeps the task definition the
        // whole configuration.
        AWS_REGION: Stack.of(this).region,
        SESSION_TTL_DAYS: String(config.api.sessionTtlDays),
        GUEST_TTL_HOURS: String(config.api.guestTtlHours),
        // The site is only served over HTTPS. Already the default under NODE_ENV=production; stated so
        // the flag does not hang on another variable.
        COOKIE_SECURE: 'true',
        MAIL_DRIVER: props.mailIdentity && config.mail ? 'ses' : 'log',
        ...(config.mail ? { MAIL_FROM: config.mail.from } : {}),
        // The S3 driver signs with the task role: it has no use for STORAGE_SIGNING_SECRET, which
        // belongs to the local-disk driver.
        STORAGE_DRIVER: 's3',
        STORAGE_BUCKET: props.uploadsBucket.bucketName,
        // CloudFront and API Gateway each append one address to X-Forwarded-For.
        TRUST_PROXY_HOPS: '2',
      },
      secrets: {
        DATABASE_PASSWORD: ecs.Secret.fromSecretsManager(database.runtimeSecret, 'password'),
        ORIGIN_VERIFY_SECRET: ecs.Secret.fromSecretsManager(props.originVerifySecret),
      },
      healthCheck: {
        command: [...commands.healthCheck],
        interval: Duration.seconds(15),
        timeout: Duration.seconds(5),
        retries: 3,
        startPeriod: Duration.seconds(30),
      },
      stopTimeout: Duration.seconds(30),
      // The API writes nothing to disk (uploads go to S3), so the container gets no writable layer.
      readonlyRootFilesystem: true,
      // An init process forwards SIGTERM, so Nest gets to close its pool on every deployment.
      linuxParameters: new ecs.LinuxParameters(this, 'LinuxParameters', { initProcessEnabled: true }),
    });

    // Least privilege: the objects of the uploads bucket, listing that one bucket and, if mail is on,
    // sending from the one verified identity.
    this.taskDefinition.addToTaskRolePolicy(
      new iam.PolicyStatement({
        sid: 'UploadsObjects',
        actions: ['s3:PutObject', 's3:GetObject', 's3:DeleteObject'],
        resources: [props.uploadsBucket.arnForObjects('*')],
      }),
    );
    // The hourly sweep of orphaned uploads lists the folders of deleted accounts (ListObjectsV2), and
    // only with this permission does S3 answer 404 instead of 403 for an object that was never
    // uploaded, which is how the API tells "not there" from "not allowed" when an upload is confirmed.
    // That second use sends no `s3:prefix`, so the statement cannot be narrowed to the `u/` folder;
    // everything in the bucket lives under it anyway. Nothing else about the bucket is granted.
    this.taskDefinition.addToTaskRolePolicy(
      new iam.PolicyStatement({
        sid: 'UploadsList',
        actions: ['s3:ListBucket'],
        resources: [props.uploadsBucket.bucketArn],
      }),
    );
    props.mailIdentity?.grantSendEmail(this.taskDefinition.taskRole);

    this.service = new ecs.FargateService(this, 'Service', {
      cluster: this.cluster,
      serviceName: `ascend-${config.stage}-api`,
      taskDefinition: this.taskDefinition,
      desiredCount: props.desiredCount,
      // Public subnet + public address replaces the NAT gateway; the security group admits nothing
      // from the internet.
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
      assignPublicIp: true,
      securityGroups: [props.securityGroup],
      // Start the new task before stopping the old one: no gap in a one-task service.
      minHealthyPercent: 100,
      maxHealthyPercent: 200,
      circuitBreaker: { enable: true, rollback: true },
      enableExecuteCommand: false,
      // SRV records carry the port, which is what the API Gateway integration resolves.
      cloudMapOptions: {
        name: 'api',
        dnsRecordType: servicediscovery.DnsRecordType.SRV,
        dnsTtl: Duration.seconds(10),
        container: this.container,
        containerPort: config.api.port,
      },
    });
    if (!this.service.cloudMapService)
      throw new Error('The service was created without a Cloud Map registration');
    this.cloudMapService = this.service.cloudMapService;

    // ---- Migrations ------------------------------------------------------------------------------
    this.migrateLogGroup = new logs.LogGroup(this, 'MigrateLogs', {
      logGroupName: `/ascend/${config.stage}/migrate`,
      retention: props.logRetention,
      removalPolicy: logRemoval,
    });

    this.migrateTaskDefinition = new ecs.FargateTaskDefinition(this, 'MigrateTaskDefinition', {
      family: `ascend-${config.stage}-migrate`,
      cpu: 256,
      memoryLimitMiB: 512,
      runtimePlatform,
    });

    this.migrateTaskDefinition.addContainer('migrate', {
      image,
      command: [...commands.migrate],
      essential: true,
      readonlyRootFilesystem: true,
      logging: ecs.LogDrivers.awsLogs({ logGroup: this.migrateLogGroup, streamPrefix: 'migrate' }),
      environment: {
        ...connection,
        NODE_ENV: 'production',
        DATABASE_USER: db.runtimeRole,
        DATABASE_OWNER_USER: db.ownerRole,
        DATABASE_ADMIN_USER: db.adminUser,
        // The application database does not exist until the first run creates it.
        DATABASE_ADMIN_NAME: 'postgres',
      },
      secrets: {
        // The runtime password is here only so the runner can set it when it creates the role.
        DATABASE_PASSWORD: ecs.Secret.fromSecretsManager(database.runtimeSecret, 'password'),
        DATABASE_OWNER_PASSWORD: ecs.Secret.fromSecretsManager(database.ownerSecret, 'password'),
        DATABASE_ADMIN_PASSWORD: ecs.Secret.fromSecretsManager(database.adminSecret, 'password'),
      },
    });
  }

  /** Public origin of the site (`WEB_ORIGIN`): links in e-mails are built from it. */
  setWebOrigin(origin: string): void {
    this.container.addEnvironment('WEB_ORIGIN', origin);
  }
}
