import { Aws, CfnOutput, Stack, Tags, type StackProps } from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as ses from 'aws-cdk-lib/aws-ses';
import { type Construct } from 'constructs';
import type { StageConfig } from './config';
import { ApiService } from './constructs/api-service';
import { Database } from './constructs/database';
import { DeployRole } from './constructs/deploy-role';
import { Edge } from './constructs/edge';
import { HttpApi } from './constructs/http-api';
import { Network } from './constructs/network';
import { Observability } from './constructs/observability';
import { Storage } from './constructs/storage';

export interface AscendStackProps extends StackProps {
  readonly config: StageConfig;
  /** Overrides `config.api.desiredCount`; the first deploy uses 0 because the database is still empty. */
  readonly apiDesiredCount?: number;
  /** `owner/name`; when set, the stack also creates the role GitHub Actions deploys with. */
  readonly githubRepository?: string;
}

/** Everything one stage needs, as described in docs/02-architecture.md ("Runtime" and "Security"). */
export class AscendStack extends Stack {
  constructor(scope: Construct, id: string, props: AscendStackProps) {
    super(scope, id, props);
    const { config } = props;
    Tags.of(this).add('project', 'ascend');
    Tags.of(this).add('stage', config.stage);

    const logRetention = retention(config.logRetentionDays);

    const network = new Network(this, 'Network', { config });
    const storage = new Storage(this, 'Storage', { config });
    const database = new Database(this, 'Database', {
      config,
      vpc: network.vpc,
      securityGroup: network.databaseSecurityGroup,
      logRetention,
    });

    // CloudFront sends it with every origin request; the API can refuse calls that lack it, which is
    // the only way to tell them apart, since an HTTP API endpoint is public by nature.
    const originVerifySecret = new secretsmanager.Secret(this, 'OriginVerifySecret', {
      description: `Ascend ${config.stage}: header value CloudFront presents to the API`,
      generateSecretString: { excludePunctuation: true, passwordLength: 48 },
    });

    const mailIdentity = config.mail
      ? new ses.EmailIdentity(this, 'MailIdentity', {
          identity: config.mail.identity.includes('@')
            ? ses.Identity.email(config.mail.identity)
            : ses.Identity.domain(config.mail.identity),
        })
      : undefined;

    const api = new ApiService(this, 'Api', {
      config,
      vpc: network.vpc,
      securityGroup: network.taskSecurityGroup,
      database,
      uploadsBucket: storage.uploadsBucket,
      originVerifySecret,
      mailIdentity,
      logRetention,
      desiredCount: props.apiDesiredCount ?? config.api.desiredCount,
    });

    const httpApi = new HttpApi(this, 'HttpApi', {
      config,
      vpc: network.vpc,
      linkSecurityGroup: network.linkSecurityGroup,
      cloudMapService: api.cloudMapService,
      logRetention,
    });

    const edge = new Edge(this, 'Edge', {
      config,
      webBucket: storage.webBucket,
      apiDomainName: httpApi.domainName,
      uploadHosts: [
        `${storage.uploadsBucketName}.s3.${Aws.REGION}.${Aws.URL_SUFFIX}`,
        `${storage.uploadsBucketName}.s3.${Aws.URL_SUFFIX}`,
      ],
      originVerifySecret,
    });

    // Both need the public origin, which only exists once the distribution does.
    api.setWebOrigin(edge.origin);
    storage.allowBrowserUploads(edge.origin);

    const observability = new Observability(this, 'Observability', {
      config,
      api: httpApi.api,
      service: api.service,
      database: database.instance,
    });

    const publicSubnets = network.vpc.selectSubnets({ subnetType: ec2.SubnetType.PUBLIC });
    const outputs: Record<string, string> = {
      SiteUrl: edge.origin,
      DistributionId: edge.distribution.distributionId,
      DistributionDomainName: edge.distribution.distributionDomainName,
      WebBucketName: storage.webBucket.bucketName,
      UploadsBucketName: storage.uploadsBucket.bucketName,
      HttpApiEndpoint: `https://${httpApi.domainName}`,
      ClusterName: api.cluster.clusterName,
      ServiceName: api.service.serviceName,
      MigrateTaskDefinitionArn: api.migrateTaskDefinition.taskDefinitionArn,
      TaskSubnetIds: publicSubnets.subnetIds.join(','),
      TaskSecurityGroupId: network.taskSecurityGroup.securityGroupId,
      ApiLogGroupName: api.logGroup.logGroupName,
      MigrateLogGroupName: api.migrateLogGroup.logGroupName,
      DatabaseEndpoint: database.instance.dbInstanceEndpointAddress,
      DatabaseAdminSecretArn: database.adminSecret.secretArn,
      DatabaseOwnerSecretArn: database.ownerSecret.secretArn,
      DatabaseRuntimeSecretArn: database.runtimeSecret.secretArn,
      AlarmTopicArn: observability.topic.topicArn,
    };

    if (props.githubRepository) {
      const deploy = new DeployRole(this, 'Deploy', {
        config,
        repository: props.githubRepository,
        cluster: api.cluster,
        migrateTaskDefinition: api.migrateTaskDefinition,
        migrateLogGroup: api.migrateLogGroup,
        webBucket: storage.webBucket,
        distribution: edge.distribution,
      });
      outputs.DeployRoleArn = deploy.role.roleArn;
    }

    // A domain identity is only usable once these three CNAMEs exist in its DNS zone.
    mailIdentity?.dkimRecords.forEach((record, index) => {
      outputs[`MailDkimRecord${index + 1}`] = `${record.name} CNAME ${record.value}`;
    });

    for (const [name, value] of Object.entries(outputs)) new CfnOutput(this, name, { value });
  }
}

function retention(days: number): logs.RetentionDays {
  if (!(days in logs.RetentionDays))
    throw new Error(`${days} days is not a CloudWatch Logs retention period`);
  return days as logs.RetentionDays;
}
