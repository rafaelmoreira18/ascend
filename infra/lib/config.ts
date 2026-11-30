/**
 * Per-stage settings. Everything that differs between `dev` and `prod` lives here, so the constructs stay
 * free of `if (stage === 'prod')`.
 */
export type StageName = 'dev' | 'prod';

export interface DomainConfig {
  /** Host the distribution answers on, for example `ascend.example.com`. */
  readonly name: string;
  /** ACM certificate for that host. CloudFront only accepts certificates issued in us-east-1. */
  readonly certificateArn: string;
}

export interface MailConfig {
  /** A domain (`example.com`) or a single address (`no-reply@example.com`) to verify in SES. */
  readonly identity: string;
  /** Value of `MAIL_FROM`; its address must belong to the identity. */
  readonly from: string;
}

export interface StageConfig {
  readonly stage: StageName;
  readonly region: string;
  /**
   * Named explicitly so that synthesis never needs an availability-zone lookup, which would require
   * credentials. Two zones is the minimum an RDS subnet group accepts.
   */
  readonly availabilityZones: readonly string[];
  readonly vpcCidr: string;

  readonly database: {
    readonly allocatedStorageGb: number;
    readonly maxAllocatedStorageGb: number;
    readonly backupRetentionDays: number;
    readonly deletionProtection: boolean;
  };

  readonly api: {
    readonly port: number;
    readonly cpu: number;
    readonly memoryMiB: number;
    /** The API runs its scheduled jobs in-process, so this stays at one. Zero is used for the first deploy. */
    readonly desiredCount: number;
    /** Ceiling applied by API Gateway before a request reaches the task. */
    readonly throttle: { readonly rateLimit: number; readonly burstLimit: number };
    readonly sessionTtlDays: number;
    readonly guestTtlHours: number;
  };

  readonly logRetentionDays: number;
  /** Keep the database (as a final snapshot), the uploads and the secrets when the stack is deleted. */
  readonly retainData: boolean;

  /** Without it the site answers on the CloudFront domain. */
  readonly domain?: DomainConfig;
  /** Without it no SES identity is created and the API keeps `MAIL_DRIVER=log`. */
  readonly mail?: MailConfig;
  /** Subscribes this address to the alarm topic. */
  readonly alarmEmail?: string;
}

const shared = {
  region: 'us-east-1',
  availabilityZones: ['us-east-1a', 'us-east-1b'],
  api: {
    port: 3200,
    cpu: 256,
    memoryMiB: 512,
    desiredCount: 1,
    throttle: { rateLimit: 50, burstLimit: 100 },
    sessionTtlDays: 30,
    guestTtlHours: 24,
  },
} as const;

export const stages: Record<StageName, StageConfig> = {
  dev: {
    ...shared,
    stage: 'dev',
    vpcCidr: '10.40.0.0/16',
    database: {
      allocatedStorageGb: 20,
      maxAllocatedStorageGb: 40,
      backupRetentionDays: 1,
      deletionProtection: false,
    },
    logRetentionDays: 14,
    retainData: false,
  },
  prod: {
    ...shared,
    stage: 'prod',
    vpcCidr: '10.41.0.0/16',
    database: {
      allocatedStorageGb: 20,
      maxAllocatedStorageGb: 100,
      backupRetentionDays: 7,
      deletionProtection: true,
    },
    logRetentionDays: 90,
    retainData: true,
  },
};

export const stackName = (stage: StageName): string => `Ascend-${stage}`;

/** Database names and roles are fixed by the data model (docs/03-data-model.md). */
export const database = {
  name: 'ascend',
  port: 5432,
  adminUser: 'ascend_admin',
  ownerRole: 'ascend_owner',
  runtimeRole: 'ascend_app',
} as const;
