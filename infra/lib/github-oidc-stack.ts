import { CfnOutput, Stack, type StackProps } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import { type Construct } from 'constructs';
import { GITHUB_OIDC_HOST } from './constructs/deploy-role';

/**
 * The GitHub OIDC identity provider. An account can hold only one per issuer, so it lives outside the
 * stage stacks (which both reference it by its well-known ARN). Skip this stack if the account already
 * trusts GitHub.
 */
export class GithubOidcStack extends Stack {
  constructor(scope: Construct, id: string, props: StackProps) {
    super(scope, id, props);

    const provider = new iam.OidcProviderNative(this, 'Provider', {
      url: `https://${GITHUB_OIDC_HOST}`,
      clientIds: ['sts.amazonaws.com'],
    });

    new CfnOutput(this, 'ProviderArn', { value: provider.oidcProviderArn });
  }
}
