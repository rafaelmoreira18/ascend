import { describe, expect, it } from 'vitest';
import { getAtt, logicalId, resourcesOfType, securityGroupId, stage } from './helpers';

describe.each(['dev', 'prod'] as const)('network (%s)', (name) => {
  const s = stage(name);
  const link = securityGroupId(s, /^API Gateway VPC link/);
  const task = securityGroupId(s, /^API task/);
  const database = securityGroupId(s, /^PostgreSQL/);

  it('has no NAT gateway and no elastic address', () => {
    s.template.resourceCountIs('AWS::EC2::NatGateway', 0);
    s.template.resourceCountIs('AWS::EC2::EIP', 0);
  });

  it('routes to the internet only from the public subnets', () => {
    const routeTables = resourcesOfType(s, 'AWS::EC2::RouteTable').map(([id]) => id);
    const routes = resourcesOfType(s, 'AWS::EC2::Route').map(([, route]) => route.Properties);

    expect(routeTables.filter((id) => /public/.test(id))).toHaveLength(2);
    expect(routeTables.filter((id) => /isolated/.test(id))).toHaveLength(2);
    // One default route per public subnet, through the internet gateway; isolated tables have none.
    expect(routes).toHaveLength(2);
    for (const route of routes) {
      expect(route.DestinationCidrBlock).toBe('0.0.0.0/0');
      expect(route.GatewayId).toEqual({ Ref: logicalId(s, 'AWS::EC2::InternetGateway') });
      expect(route.RouteTableId.Ref).toMatch(/public/);
    }
  });

  it('admits nothing from the internet in any security group', () => {
    for (const [, group] of resourcesOfType(s, 'AWS::EC2::SecurityGroup')) {
      expect(group.Properties.SecurityGroupIngress ?? []).toEqual([]);
    }
    for (const [, rule] of resourcesOfType(s, 'AWS::EC2::SecurityGroupIngress')) {
      expect(rule.Properties.CidrIp).toBeUndefined();
      expect(rule.Properties.CidrIpv6).toBeUndefined();
      expect(rule.Properties.SourceSecurityGroupId).toBeDefined();
    }
  });

  it('lets only the VPC link reach the task, on the API port', () => {
    const rules = resourcesOfType(s, 'AWS::EC2::SecurityGroupIngress')
      .map(([, rule]) => rule.Properties)
      .filter((rule) => rule.GroupId['Fn::GetAtt'][0] === task);

    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({
      SourceSecurityGroupId: getAtt(link, 'GroupId'),
      IpProtocol: 'tcp',
      FromPort: 3200,
      ToPort: 3200,
    });
  });

  it('lets only the task reach the database, on 5432', () => {
    const rules = resourcesOfType(s, 'AWS::EC2::SecurityGroupIngress')
      .map(([, rule]) => rule.Properties)
      .filter((rule) => rule.GroupId['Fn::GetAtt'][0] === database);

    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({
      SourceSecurityGroupId: getAtt(task, 'GroupId'),
      IpProtocol: 'tcp',
      FromPort: 5432,
      ToPort: 5432,
    });
  });

  it('lets the VPC link talk to the task and nothing else', () => {
    const egress = resourcesOfType(s, 'AWS::EC2::SecurityGroupEgress').map(([, rule]) => rule.Properties);
    expect(egress).toHaveLength(1);
    expect(egress[0]).toMatchObject({
      GroupId: getAtt(link, 'GroupId'),
      DestinationSecurityGroupId: getAtt(task, 'GroupId'),
      FromPort: 3200,
    });
    // The group itself must declare an egress rule, or EC2 keeps its implicit allow-all.
    const inline = s.json.Resources[link]!.Properties.SecurityGroupEgress;
    expect(inline).toEqual([expect.objectContaining({ CidrIp: '255.255.255.255/32' })]);
  });

  it('puts the VPC link in the isolated subnets with its own security group', () => {
    const vpcLink = s.json.Resources[logicalId(s, 'AWS::ApiGatewayV2::VpcLink')]!.Properties;
    expect(vpcLink.SecurityGroupIds).toEqual([getAtt(link, 'GroupId')]);
    expect(vpcLink.SubnetIds).toHaveLength(2);
    for (const subnet of vpcLink.SubnetIds) expect(subnet.Ref).toMatch(/isolated/);
  });

  it('runs the service in the public subnets, behind the task security group only', () => {
    const service = s.json.Resources[logicalId(s, 'AWS::ECS::Service')]!.Properties;
    const network = service.NetworkConfiguration.AwsvpcConfiguration;
    expect(network.AssignPublicIp).toBe('ENABLED');
    expect(network.SecurityGroups).toEqual([getAtt(task, 'GroupId')]);
    for (const subnet of network.Subnets) expect(subnet.Ref).toMatch(/public/);
    expect(service.LoadBalancers).toEqual([]);
  });

  it('does not hand out public addresses by default', () => {
    for (const [, subnet] of resourcesOfType(s, 'AWS::EC2::Subnet')) {
      expect(subnet.Properties.MapPublicIpOnLaunch).toBe(false);
    }
  });

  it('keeps the default security group closed', () => {
    s.template.hasResourceProperties('Custom::VpcRestrictDefaultSG', {
      DefaultSecurityGroupId: getAtt(logicalId(s, 'AWS::EC2::VPC'), 'DefaultSecurityGroup'),
    });
  });
});
