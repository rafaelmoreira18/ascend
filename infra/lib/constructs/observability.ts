import { Aws, Duration } from 'aws-cdk-lib';
import type * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import { SnsAction } from 'aws-cdk-lib/aws-cloudwatch-actions';
import type * as ecs from 'aws-cdk-lib/aws-ecs';
import * as iam from 'aws-cdk-lib/aws-iam';
import type * as rds from 'aws-cdk-lib/aws-rds';
import * as sns from 'aws-cdk-lib/aws-sns';
import { EmailSubscription } from 'aws-cdk-lib/aws-sns-subscriptions';
import { Construct } from 'constructs';
import type { StageConfig } from '../config';

export interface ObservabilityProps {
  readonly config: StageConfig;
  readonly api: apigwv2.IHttpApi;
  readonly service: ecs.FargateService;
  readonly database: rds.IDatabaseInstance;
}

/** Three alarms that each mean "a visitor is being failed right now", all sent to one topic. */
export class Observability extends Construct {
  readonly topic: sns.Topic;
  readonly alarms: cloudwatch.Alarm[];

  constructor(scope: Construct, id: string, props: ObservabilityProps) {
    super(scope, id);
    const { config } = props;
    const name = (suffix: string) => `ascend-${config.stage}-${suffix}`;

    this.topic = new sns.Topic(this, 'AlarmTopic', {
      displayName: `Ascend ${config.stage} alarms`,
      enforceSSL: true,
    });
    if (config.alarmEmail) this.topic.addSubscription(new EmailSubscription(config.alarmEmail));
    // `enforceSSL` gives the topic an explicit policy, which replaces the default one that let the
    // account's own alarms publish. Without this statement the alarms would fire into the void.
    this.topic.addToResourcePolicy(
      new iam.PolicyStatement({
        sid: 'AllowStageAlarms',
        actions: ['sns:Publish'],
        principals: [new iam.ServicePrincipal('cloudwatch.amazonaws.com')],
        resources: [this.topic.topicArn],
        conditions: {
          StringEquals: { 'aws:SourceAccount': Aws.ACCOUNT_ID },
          ArnLike: {
            'aws:SourceArn': `arn:${Aws.PARTITION}:cloudwatch:${Aws.REGION}:${Aws.ACCOUNT_ID}:alarm:${name('*')}`,
          },
        },
      }),
    );

    const serverErrors = new cloudwatch.Alarm(this, 'ServerErrors', {
      alarmName: name('api-5xx'),
      alarmDescription: 'The API answered 5xx at least 5 times in 5 minutes, twice in a row',
      metric: props.api.metricServerError({ period: Duration.minutes(5), statistic: 'Sum' }),
      threshold: 5,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      evaluationPeriods: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    // ECS publishes one CPU sample per running task per minute, so "no samples" means "no task".
    // This reads the task count without paying for Container Insights.
    const noRunningTask = new cloudwatch.Alarm(this, 'NoRunningTask', {
      alarmName: name('api-no-running-task'),
      alarmDescription: 'No API task has been running for 3 minutes',
      metric: props.service.metricCpuUtilization({ period: Duration.minutes(1), statistic: 'SampleCount' }),
      threshold: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.LESS_THAN_THRESHOLD,
      evaluationPeriods: 3,
      treatMissingData: cloudwatch.TreatMissingData.BREACHING,
    });

    const databaseCpu = new cloudwatch.Alarm(this, 'DatabaseCpu', {
      alarmName: name('db-cpu-high'),
      alarmDescription: 'Database CPU above 80% for 15 minutes (a burstable instance is spending credits)',
      metric: props.database.metricCPUUtilization({ period: Duration.minutes(5), statistic: 'Average' }),
      threshold: 80,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
      evaluationPeriods: 3,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    this.alarms = [serverErrors, noRunningTask, databaseCpu];
    const action = new SnsAction(this.topic);
    for (const alarm of this.alarms) {
      alarm.addAlarmAction(action);
      alarm.addOkAction(action);
    }
  }
}
