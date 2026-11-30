import { Aws, Stack } from 'aws-cdk-lib';
import type * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import type * as ecs from 'aws-cdk-lib/aws-ecs';
import * as iam from 'aws-cdk-lib/aws-iam';
import type * as logs from 'aws-cdk-lib/aws-logs';
import type * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
import type { StageConfig } from '../config';

export const GITHUB_OIDC_HOST = 'token.actions.githubusercontent.com';

export interface DeployRoleProps {
  readonly config: StageConfig;
  /** `owner/name` of the GitHub repository whose workflows may deploy this stage. */
  readonly repository: string;
  readonly cluster: ecs.ICluster;
  readonly migrateTaskDefinition: ecs.FargateTaskDefinition;
  readonly migrateLogGroup: logs.ILogGroup;
  readonly webBucket: s3.IBucket;
  readonly distribution: cloudfront.IDistribution;
}

/**
 * The role `.github/workflows/deploy.yml` assumes through GitHub OIDC: no access key is stored anywhere.
 * It is bound to one repository and to the GitHub environment named after the stage, so the reviewers
 * configured on that environment are the ones who gate a production deploy.
 *
 * It can do exactly what the workflow does: hand over to the CDK bootstrap roles, run the migrate task,
 * publish the web bucket and invalidate the distribution.
 */
export class DeployRole extends Construct {
  readonly role: iam.Role;

  constructor(scope: Construct, id: string, props: DeployRoleProps) {
    super(scope, id);
    const { config } = props;
    const stack = Stack.of(this);

    const provider = iam.OidcProviderNative.fromOidcProviderArn(
      this,
      'GithubProvider',
      `arn:${Aws.PARTITION}:iam::${Aws.ACCOUNT_ID}:oidc-provider/${GITHUB_OIDC_HOST}`,
    );

    this.role = new iam.Role(this, 'Role', {
      roleName: `ascend-${config.stage}-github-deploy`,
      description: `GitHub Actions deploy of Ascend ${config.stage} from ${props.repository}`,
      assumedBy: new iam.WebIdentityPrincipal(provider.oidcProviderArn, {
        StringEquals: {
          [`${GITHUB_OIDC_HOST}:aud`]: 'sts.amazonaws.com',
          [`${GITHUB_OIDC_HOST}:sub`]: `repo:${props.repository}:environment:${config.stage}`,
        },
      }),
    });

    const allow = (sid: string, actions: string[], resources: string[], conditions?: iam.Conditions) =>
      this.role.addToPolicy(new iam.PolicyStatement({ sid, actions, resources, conditions }));

    // `cdk deploy` itself runs as the bootstrap roles; this role only needs to become them.
    allow(
      'AssumeCdkBootstrapRoles',
      ['sts:AssumeRole'],
      [`arn:${Aws.PARTITION}:iam::${Aws.ACCOUNT_ID}:role/cdk-hnb659fds-*-${Aws.ACCOUNT_ID}-${Aws.REGION}`],
    );
    allow('ReadStackOutputs', ['cloudformation:DescribeStacks'], [stack.stackId]);

    const migrate = props.migrateTaskDefinition;
    allow(
      'RunMigrations',
      ['ecs:RunTask'],
      [
        stack.formatArn({
          service: 'ecs',
          resource: 'task-definition',
          resourceName: `${migrate.family}:*`,
        }),
      ],
      { ArnEquals: { 'ecs:cluster': props.cluster.clusterArn } },
    );
    allow(
      'PassMigrateRoles',
      ['iam:PassRole'],
      [migrate.taskRole.roleArn, migrate.obtainExecutionRole().roleArn],
      { StringEquals: { 'iam:PassedToService': 'ecs-tasks.amazonaws.com' } },
    );
    allow(
      'WatchMigrations',
      ['ecs:DescribeTasks'],
      [stack.formatArn({ service: 'ecs', resource: 'task', resourceName: `${props.cluster.clusterName}/*` })],
    );
    allow('ReadMigrationLogs', ['logs:GetLogEvents'], [`${props.migrateLogGroup.logGroupArn}:*`]);

    allow('ListWebBucket', ['s3:ListBucket'], [props.webBucket.bucketArn]);
    allow(
      'PublishWeb',
      ['s3:PutObject', 's3:GetObject', 's3:DeleteObject'],
      [props.webBucket.arnForObjects('*')],
    );
    allow(
      'InvalidateDistribution',
      ['cloudfront:CreateInvalidation', 'cloudfront:GetInvalidation'],
      [
        stack.formatArn({
          service: 'cloudfront',
          region: '',
          resource: 'distribution',
          resourceName: props.distribution.distributionId,
        }),
      ],
    );
  }
}
