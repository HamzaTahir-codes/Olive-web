#!/usr/bin/env bash
# Usage: run-migration-job.sh <rendered.yaml> <api-deployment-name> <namespace> <api-image>
#
# Builds a one-off Kubernetes Job from the API Deployment's pod spec in the
# rendered manifests (same image, env, envFrom, serviceAccount, securityContext)
# and runs `npx prisma migrate deploy` (see docs/ARCHITECTURE.md "Docker images").
# Waits for completion and fails (printing logs) if the Job fails.
set -euo pipefail

rendered="$1"
deploy="$2"
ns="$3"
image="$4"
timeout_s="${MIGRATION_TIMEOUT_SECONDS:-900}"
job="olivia-migrate-${GITHUB_SHA:0:7}-${GITHUB_RUN_ATTEMPT:-1}-$(date +%s)"
job="${job:0:63}"

DEPLOY="$deploy" yq -o=json 'select(.kind == "Deployment" and .metadata.name == env(DEPLOY))' "$rendered" > "$RUNNER_TEMP/api-deploy.json"
[ -s "$RUNNER_TEMP/api-deploy.json" ] || { echo "::error::Deployment $deploy not found in rendered manifests"; exit 1; }

jq --arg name "$job" --arg ns "$ns" --arg image "$image" --argjson deadline "$timeout_s" '
  .spec.template.spec as $pod
  | ($pod.containers[0]) as $c
  | {
      apiVersion: "batch/v1",
      kind: "Job",
      metadata: {
        name: $name,
        namespace: $ns,
        labels: { "app.kubernetes.io/name": "olivia-migrate", "app.kubernetes.io/part-of": "olivia-market" }
      },
      spec: {
        backoffLimit: 0,
        activeDeadlineSeconds: $deadline,
        ttlSecondsAfterFinished: 86400,
        template: {
          metadata: { labels: { "app.kubernetes.io/name": "olivia-migrate" } },
          spec: ({
            restartPolicy: "Never",
            containers: [ ({
              name: "migrate",
              image: $image,
              command: ["npx", "prisma", "migrate", "deploy"],
              env: ($c.env // []),
              envFrom: ($c.envFrom // []),
              securityContext: ($c.securityContext // {}),
              volumeMounts: ($c.volumeMounts // []),
              resources: { requests: { cpu: "100m", memory: "256Mi" }, limits: { memory: "512Mi" } }
            } | with_entries(select(.value != null))) ]
          } + ($pod | {serviceAccountName, imagePullSecrets, securityContext, volumes, nodeSelector, tolerations}
                    | with_entries(select(.value != null))))
        }
      }
    }' "$RUNNER_TEMP/api-deploy.json" > "$RUNNER_TEMP/migrate-job.json"

echo "Creating migration Job $ns/$job with image $image"
kubectl apply -f "$RUNNER_TEMP/migrate-job.json"

deadline=$(( $(date +%s) + timeout_s + 60 ))
while true; do
  succeeded=$(kubectl -n "$ns" get job "$job" -o jsonpath='{.status.succeeded}' 2>/dev/null || true)
  failed=$(kubectl -n "$ns" get job "$job" -o jsonpath='{.status.failed}' 2>/dev/null || true)
  if [ "${succeeded:-0}" -ge 1 ]; then
    echo "Migration succeeded"
    kubectl -n "$ns" logs "job/$job" --tail=200 || true
    exit 0
  fi
  if [ "${failed:-0}" -ge 1 ] || [ "$(date +%s)" -ge "$deadline" ]; then
    echo "::error::Migration Job $job failed or timed out"
    kubectl -n "$ns" describe job "$job" || true
    kubectl -n "$ns" logs "job/$job" --tail=500 || true
    exit 1
  fi
  sleep 5
done
