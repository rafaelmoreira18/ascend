# Shared by the scripts in this folder; sourced, never executed.
# Requires the AWS CLI v2 with credentials for the account that holds the stack.

usage() {
  echo "usage: $(basename "$0") <dev|prod> $1" >&2
  exit 2
}

stage="${1:-}"
case "$stage" in
  dev | prod) ;;
  *) usage "${USAGE_ARGS:-}" ;;
esac

stack="Ascend-${stage}"
export AWS_REGION="${AWS_REGION:-us-east-1}"
export AWS_PAGER=""

# Reads one output of the stage's stack; fails if it is missing, so a typo never becomes an empty argument.
stack_output() {
  local value
  value="$(aws cloudformation describe-stacks --stack-name "$stack" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue | [0]" --output text)"
  if [ -z "$value" ] || [ "$value" = "None" ]; then
    echo "Stack $stack has no output named $1" >&2
    return 1
  fi
  printf '%s' "$value"
}
