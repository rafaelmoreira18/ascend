import { Aws, Duration, RemovalPolicy } from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
import type { StageConfig } from '../config';

export interface StorageProps {
  readonly config: StageConfig;
}

/**
 * Two private buckets. `web` holds the built PWA and is read only by CloudFront (origin access control).
 * `uploads` receives the users' images straight from the browser through presigned URLs.
 */
export class Storage extends Construct {
  readonly webBucket: s3.Bucket;
  readonly uploadsBucket: s3.Bucket;
  /**
   * The uploads bucket has a fixed name so that the content security policy can mention it without
   * referencing the bucket resource: the bucket's CORS rule already points at the distribution, and the
   * opposite reference would close a dependency cycle.
   */
  readonly uploadsBucketName: string;

  constructor(scope: Construct, id: string, props: StorageProps) {
    super(scope, id);
    const { config } = props;

    const common: s3.BucketProps = {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
    };

    // A build artefact: always safe to delete with the stack.
    this.webBucket = new s3.Bucket(this, 'WebBucket', {
      ...common,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    this.uploadsBucketName = `ascend-${config.stage}-uploads-${Aws.ACCOUNT_ID}-${Aws.REGION}`;
    this.uploadsBucket = new s3.Bucket(this, 'UploadsBucket', {
      ...common,
      bucketName: this.uploadsBucketName,
      removalPolicy: config.retainData ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      autoDeleteObjects: !config.retainData,
      lifecycleRules: [
        {
          id: 'abort-incomplete-uploads',
          abortIncompleteMultipartUploadAfter: Duration.days(1),
        },
      ],
    });
  }

  /** Lets pages served from `origin` send the presigned PUT and read the result back. */
  allowBrowserUploads(origin: string): void {
    this.uploadsBucket.addCorsRule({
      allowedOrigins: [origin],
      allowedMethods: [s3.HttpMethods.PUT, s3.HttpMethods.GET, s3.HttpMethods.HEAD],
      allowedHeaders: ['content-type', 'content-length', 'content-md5', 'x-amz-*'],
      exposedHeaders: ['ETag'],
      maxAge: 3600,
    });
  }
}
