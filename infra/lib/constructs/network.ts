import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { Construct } from 'constructs';
import { database, type StageConfig } from '../config';

export interface NetworkProps {
  readonly config: StageConfig;
}

/**
 * VPC without a NAT gateway: the task lives in a public subnet with a public address for its outbound calls
 * (podcast feeds, SES, ECR), the database in subnets that have no route out at all.
 *
 * The three security groups form a chain and nothing else is admitted anywhere:
 * `VPC link -> task (API port) -> database (5432)`.
 */
export class Network extends Construct {
  readonly vpc: ec2.Vpc;
  readonly linkSecurityGroup: ec2.SecurityGroup;
  readonly taskSecurityGroup: ec2.SecurityGroup;
  readonly databaseSecurityGroup: ec2.SecurityGroup;

  constructor(scope: Construct, id: string, props: NetworkProps) {
    super(scope, id);
    const { config } = props;

    this.vpc = new ec2.Vpc(this, 'Vpc', {
      ipAddresses: ec2.IpAddresses.cidr(config.vpcCidr),
      availabilityZones: [...config.availabilityZones],
      natGateways: 0,
      subnetConfiguration: [
        // Instances get no address by default; the service asks for one explicitly.
        { name: 'public', subnetType: ec2.SubnetType.PUBLIC, cidrMask: 24, mapPublicIpOnLaunch: false },
        { name: 'isolated', subnetType: ec2.SubnetType.PRIVATE_ISOLATED, cidrMask: 24 },
      ],
    });

    // Free, and keeps image layers and uploads traffic on the AWS network.
    this.vpc.addGatewayEndpoint('S3', { service: ec2.GatewayVpcEndpointAwsService.S3 });

    this.linkSecurityGroup = new ec2.SecurityGroup(this, 'LinkSecurityGroup', {
      vpc: this.vpc,
      description: 'API Gateway VPC link: may only talk to the API task',
      allowAllOutbound: false,
    });

    this.taskSecurityGroup = new ec2.SecurityGroup(this, 'TaskSecurityGroup', {
      vpc: this.vpc,
      description: 'API task: admits the VPC link only, free outbound for feeds, SES and ECR',
      allowAllOutbound: true,
    });

    this.databaseSecurityGroup = new ec2.SecurityGroup(this, 'DatabaseSecurityGroup', {
      vpc: this.vpc,
      description: 'PostgreSQL: admits the API task only',
      allowAllOutbound: false,
    });

    const apiPort = ec2.Port.tcp(config.api.port);
    this.linkSecurityGroup.addEgressRule(this.taskSecurityGroup, apiPort, 'VPC link to the API');
    // A rule towards another group is a separate resource, and CloudFormation only drops EC2's implicit
    // "allow all outbound" when the group itself declares an egress rule. This one matches no traffic.
    this.linkSecurityGroup.addEgressRule(
      ec2.Peer.ipv4('255.255.255.255/32'),
      ec2.Port.icmpTypeAndCode(252, 86),
      'Matches nothing: closes the implicit allow-all',
    );
    this.taskSecurityGroup.addIngressRule(this.linkSecurityGroup, apiPort, 'VPC link to the API');
    this.databaseSecurityGroup.addIngressRule(
      this.taskSecurityGroup,
      ec2.Port.tcp(database.port),
      'API task to PostgreSQL',
    );
  }
}
