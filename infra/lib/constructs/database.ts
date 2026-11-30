import { Duration, RemovalPolicy } from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import { Construct } from 'constructs';
import { database, type StageConfig } from '../config';

export interface DatabaseProps {
  readonly config: StageConfig;
  readonly vpc: ec2.IVpc;
  readonly securityGroup: ec2.ISecurityGroup;
  readonly logRetention: logs.RetentionDays;
}

/**
 * PostgreSQL 17 plus the three credentials the data model asks for, each in its own secret:
 *
 * - `adminSecret`: the RDS master user. Used once per database, to create the two roles below.
 * - `ownerSecret`: `ascend_owner`, owns the schema and runs migrations.
 * - `runtimeSecret`: `ascend_app`, what the API connects as. It owns nothing and cannot bypass RLS.
 *
 * Only the migrate task may read the first two. Keeping them apart is what makes row level security a
 * guarantee instead of a convention: a compromised API task holds no credential that can switch RLS off.
 */
export class Database extends Construct {
  readonly instance: rds.DatabaseInstance;
  readonly adminSecret: secretsmanager.ISecret;
  readonly ownerSecret: secretsmanager.Secret;
  readonly runtimeSecret: secretsmanager.Secret;

  constructor(scope: Construct, id: string, props: DatabaseProps) {
    super(scope, id);
    const { config } = props;
    const dataRemoval = config.retainData ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;
    const identifier = `ascend-${config.stage}`;

    const engine = rds.DatabaseInstanceEngine.postgres({ version: rds.PostgresEngineVersion.VER_17 });

    // RDS writes to this exact name; creating it first is what lets us set a retention without the
    // log-retention custom resource.
    const logGroup = new logs.LogGroup(this, 'PostgresLogs', {
      logGroupName: `/aws/rds/instance/${identifier}/postgresql`,
      retention: props.logRetention,
      removalPolicy: dataRemoval,
    });

    const parameterGroup = new rds.ParameterGroup(this, 'Parameters', {
      engine,
      description: `Ascend ${config.stage}: TLS required, slow statements logged`,
      parameters: {
        'rds.force_ssl': '1',
        log_min_duration_statement: '500',
      },
    });

    this.instance = new rds.DatabaseInstance(this, 'Instance', {
      engine,
      instanceIdentifier: identifier,
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
      vpc: props.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroups: [props.securityGroup],
      publiclyAccessible: false,
      multiAz: false,
      // No `databaseName`: the first migration run creates the database, so that it is owned by
      // `ascend_owner` instead of the master user.
      port: database.port,
      credentials: rds.Credentials.fromGeneratedSecret(database.adminUser),
      parameterGroup,
      storageType: rds.StorageType.GP3,
      allocatedStorage: config.database.allocatedStorageGb,
      maxAllocatedStorage: config.database.maxAllocatedStorageGb,
      storageEncrypted: true,
      backupRetention: Duration.days(config.database.backupRetentionDays),
      deleteAutomatedBackups: !config.retainData,
      deletionProtection: config.database.deletionProtection,
      removalPolicy: config.retainData ? RemovalPolicy.SNAPSHOT : RemovalPolicy.DESTROY,
      autoMinorVersionUpgrade: true,
      cloudwatchLogsExports: ['postgresql'],
      caCertificate: rds.CaCertificate.RDS_CA_RSA2048_G1,
    });
    this.instance.node.addDependency(logGroup);

    if (!this.instance.secret) throw new Error('The database instance was created without a master secret');
    this.adminSecret = this.instance.secret;

    this.ownerSecret = this.roleSecret('OwnerSecret', database.ownerRole, 'owns the schema, runs migrations');
    this.runtimeSecret = this.roleSecret(
      'RuntimeSecret',
      database.runtimeRole,
      'API runtime, subject to RLS',
    );
    for (const secret of [this.ownerSecret, this.runtimeSecret]) secret.applyRemovalPolicy(dataRemoval);
  }

  private roleSecret(id: string, role: string, purpose: string): secretsmanager.Secret {
    return new secretsmanager.Secret(this, id, {
      description: `Ascend database role ${role}: ${purpose}`,
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ username: role }),
        generateStringKey: 'password',
        // Letters and digits only: the password ends up inside a connection URL.
        excludePunctuation: true,
        passwordLength: 40,
      },
    });
  }
}
