#!/usr/bin/env bash
# Runs the stage's migrate task once (same image as the API, connected as ascend_owner), waits for it
# and exits with the container's exit code.
#
#   infra/scripts/migrate.sh dev
set -euo pipefail
source "$(dirname "$0")/_lib.sh"

cluster="$(stack_output ClusterName)"
task_definition="$(stack_output MigrateTaskDefinitionArn)"
subnets="$(stack_output TaskSubnetIds)"
security_group="$(stack_output TaskSecurityGroupId)"
log_group="$(stack_output MigrateLogGroupName)"

echo "Starting ${task_definition##*/} in cluster $cluster"
# A public address stands in for the NAT gateway: the task needs it to pull its image.
run="$(aws ecs run-task \
  --cluster "$cluster" \
  --task-definition "$task_definition" \
  --launch-type FARGATE \
  --count 1 \
  --started-by "migrate-${GITHUB_RUN_ID:-manual}" \
  --network-configuration "awsvpcConfiguration={subnets=[$subnets],securityGroups=[$security_group],assignPublicIp=ENABLED}" \
  --query '{task: tasks[0].taskArn, failure: failures[0].reason}' \
  --output json)"

task_arn="$(printf '%s' "$run" | node -pe 'JSON.parse(require("fs").readFileSync(0, "utf8")).task ?? ""')"
if [ -z "$task_arn" ]; then
  echo "The task could not be started: $run" >&2
  exit 1
fi
task_id="${task_arn##*/}"
echo "Task $task_id started, waiting for it to stop"

# The waiter gives up after 10 minutes; one retry covers a slow image pull plus a long migration.
aws ecs wait tasks-stopped --cluster "$cluster" --tasks "$task_arn" ||
  aws ecs wait tasks-stopped --cluster "$cluster" --tasks "$task_arn"

echo "---- output ----"
aws logs get-log-events \
  --log-group-name "$log_group" \
  --log-stream-name "migrate/migrate/$task_id" \
  --start-from-head \
  --query 'events[].message' \
  --output text | tr '\t' '\n' || echo "(no log stream: the container never started)"
echo "----------------"

exit_code="$(aws ecs describe-tasks --cluster "$cluster" --tasks "$task_arn" \
  --query 'tasks[0].containers[0].exitCode' --output text)"
if [ "$exit_code" != "0" ]; then
  reason="$(aws ecs describe-tasks --cluster "$cluster" --tasks "$task_arn" \
    --query 'tasks[0].[stoppedReason, containers[0].reason]' --output text)"
  echo "Migrations failed (exit code: $exit_code). $reason" >&2
  exit 1
fi
echo "Migrations applied"
