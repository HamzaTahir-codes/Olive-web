# Olivia Market — Operations Runbook

Related: [SCALING.md](SCALING.md) · [SECURITY.md](SECURITY.md) · `docs/ARCHITECTURE.md`

## 1. Local stack (Docker Compose)

```bash
cp .env.example .env            # optional — every value has a default
docker compose up -d --build    # build api/web images, start everything
docker compose ps               # all services healthy; migrate + minio-init "exited (0)"
```

Start order (enforced by `depends_on` conditions): postgres → pgbouncer / redis / minio →
`minio-init` (creates public-read bucket `olivia-media`) → `migrate` (`prisma migrate deploy`
**direct to postgres**, then `npm run db:seed` if `RUN_SEED=true`) → api ×3 + worker ×2 →
web ×2 → nginx.

| URL | What |
|---|---|
| http://localhost | storefront (nginx → web) |
| http://localhost/api/v1/products | API via nginx (look for `X-Cache-Status`) |
| http://localhost/api/docs | OpenAPI |
| http://localhost/nginx-health | LB health |
| http://localhost:8025 | MailHog |
| http://localhost:9001 | MinIO console (`olivia` / `olivia-minio-secret`) |
| localhost:5432 / 6432 / 6379 | postgres / pgbouncer / redis (dev only; hidden in prod override) |

Seed logins: `admin@olivia.test / Admin123!`, `vendor@olivia.test / Vendor123!`,
`customer@olivia.test / Customer123!`.

Common commands:
```bash
docker compose logs -f api                       # all api replicas, interleaved
docker compose up -d --scale api=5               # scale a tier; nginx re-resolves within 10 s
docker compose up -d --scale web=3 --scale worker=4
docker compose run --rm migrate                  # re-run migrations (+ seed)
docker compose exec postgres psql -U olivia      # psql
docker compose up -d --build api worker          # rebuild after backend changes
docker compose down                              # stop (keeps volumes)
docker compose down -v                           # stop AND wipe DB/redis/minio data
```

Prod-like single host (limits, no DB ports, rotated logs):
```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```
Note: the prod override is sized for a ≥ 16 GB host; the base file fits in ~6 GB.

**How local load balancing works:** nginx uses Docker's DNS (`resolver 127.0.0.11 valid=10s`)
and `server api:4000 resolve` (nginx ≥ 1.27.3) so every replica IP is an upstream member,
re-resolved every 10 s; `least_conn` + keepalive pools; a replica failing 3 times in 10 s is
skipped for 10 s; idempotent requests are retried on another replica.

## 2. Kubernetes deploy (EKS)

Prereqs (once per cluster, Helm): metrics-server, aws-load-balancer-controller (IRSA role
`irsa_role_arns.aws_load_balancer_controller`; set `clusterName`, `region`, `vpcId`),
cluster-autoscaler (or Karpenter), external-dns, External Secrets Operator,
kube-prometheus-stack, and for staging ingress-nginx + cert-manager (`letsencrypt-staging`
/ `letsencrypt-prod` ClusterIssuers).

```bash
aws eks update-kubeconfig --name olivia-production --region us-east-1
cd infra/k8s/overlays/production
kustomize edit set image olivia/api=<acct>.dkr.ecr.us-east-1.amazonaws.com/olivia/api:<sha> \
                         olivia/web=<acct>.dkr.ecr.us-east-1.amazonaws.com/olivia/web:<sha>
kubectl kustomize . | kubectl diff -f - || true      # review
# 1) migrations (see section 4) 2) app:
kubectl apply -k .
kubectl -n olivia rollout status deploy/api --timeout=10m
kubectl -n olivia rollout status deploy/web --timeout=10m
kubectl -n olivia rollout status deploy/worker --timeout=10m
```
CI does this in `.github/workflows/deploy-k8s.yml` (CD generates the migration Job from the
API Deployment's pod spec). Fill the placeholder ARNs in `overlays/production/ingress-alb.yaml`
and the IRSA ARNs from `terraform output`.

Zero-downtime mechanics: `maxUnavailable: 0`, readiness on `/health/ready`, ALB pod
readiness gates, `preStop sleep 15` so endpoints/targets deregister before SIGTERM,
45 s grace (90 s for workers to finish jobs), PDBs for node drains.

## 3. Rollback

```bash
kubectl -n olivia rollout undo deploy/api          # previous ReplicaSet (also web, worker)
kubectl -n olivia rollout history deploy/api
kubectl -n olivia rollout undo deploy/api --to-revision=<n>
```
Or redeploy the previous git SHA through CD (preferred — keeps git as source of truth).
Migrations are **forward-only**; because they follow expand → migrate → contract, the previous
app version still works against the new schema. Never roll back a migration by hand
during an incident; ship a fix-forward migration.

## 4. Database migrations

- Run **before** the app rollout, **direct to the primary** (`DIRECT_URL`), never through
  PgBouncer/RDS Proxy (advisory locks / prepared statements).
- Local: `docker compose run --rm migrate`.
- Kubernetes (manual, optional): 
  ```bash
  kubectl -n olivia delete job olivia-migrate --ignore-not-found
  kubectl apply -k infra/k8s/overlays/production/migrate
  kubectl -n olivia wait --for=condition=complete job/olivia-migrate --timeout=10m
  kubectl -n olivia logs job/olivia-migrate
  ```
- Rules: additive first (new nullable columns, new tables, `CREATE INDEX CONCURRENTLY`
  via raw SQL migration), backfill in the worker, drop old columns in a later release.
  `statement_timeout` is 30 s in RDS — long backfills belong in jobs, not migrations.

## 5. Backups & restore

| Data | Backup | Restore |
|---|---|---|
| RDS | automated snapshots 14 d + PITR (5 min RPO), final snapshot on delete | `aws rds restore-db-instance-to-point-in-time --source-db-instance-identifier olivia-production-primary --target-db-instance-identifier olivia-restore-<date> --restore-time <ISO>` then repoint `DIRECT_URL`/proxy target or copy data back |
| Redis | daily snapshot, 7 d | cache is rebuildable; queues: restore snapshot into a new replication group only if jobs were lost |
| S3 media | versioning (30 d non-current) | `aws s3api list-object-versions` + copy the prior version back |
| Local | `docker compose exec postgres pg_dump -U olivia -Fc olivia > olivia.dump` | `docker compose exec -T postgres pg_restore -U olivia -d olivia --clean < olivia.dump` |

Test a PITR restore quarterly into staging; record duration (RTO target < 1 h).

## 6. Incident response

1. **Acknowledge** the page, open an incident channel, assign an incident commander.
2. **Assess** with Grafana "Olivia Market - Service Overview": RPS, p95, 5xx, saturation.
3. **Mitigate first** (rollback, scale, feature-flag off), root-cause later.
4. **Communicate** status every 30 min; **postmortem** within 5 business days (blameless).

Severity: SEV1 checkout/site down or data loss · SEV2 degraded (p95 > 1.5 s, 5xx > 2 %) ·
SEV3 single feature/vendor impact.

### High latency
- Is the HPA at max (`HpaAtMaxReplicas`)? → raise `maxReplicas` / node group max.
- Event-loop lag high → CPU-bound code on request path; check recent deploy → rollback.
- DB: RDS Performance Insights top SQL; `pg_stat_statements`; replica lag (stale reads).
- Redis hit ratio dropped (cache keys changed in a deploy?) → expect DB load spike.

### Elevated 5xx
- `kubectl -n olivia logs deploy/api --since=10m | grep '"level":50'`; correlate with
  `X-Request-ID` from nginx/ALB logs.
- Started with a deploy → `kubectl rollout undo`.
- 502/504 only at the edge → pods restarting/unready (`kubectl get pods`, events).

### CrashLoop
- `kubectl -n olivia describe pod <pod>` (OOMKilled? → raise memory limit / `--max-old-space-size`),
  `kubectl logs <pod> --previous`. Missing secret keys show up as startup validation errors.

### DB connections
- `PostgresConnectionsHigh` / RDS `DatabaseConnections` alarm: look for pool leaks after a deploy,
  RDS Proxy pinning (`DatabaseConnectionsCurrentlySessionPinned`), long transactions
  (`SELECT * FROM pg_stat_activity WHERE state <> 'idle' ORDER BY xact_start`).
  Kill runaway queries with `pg_terminate_backend(pid)`. Lower `connection_limit` if needed.

### Redis memory
- `noeviction` means writes fail at 100 %. Find big keys (`redis-cli --bigkeys`, per shard),
  ensure cache keys have TTLs, trim BullMQ completed/failed jobs; scale node type
  (online in ElastiCache) or add shards.

### Under attack / scraping
- WAF sampled requests → add an IP set block or lower the rate-based limit;
  enable `AWSManagedRulesBotControlRuleSet` if needed.

## 7. Routine operations

- Scale manually (temporarily): `kubectl -n olivia scale deploy/api --replicas=10`
  (the HPA keeps control; set `minReplicas` before a known event such as a sale).
- Restart: `kubectl -n olivia rollout restart deploy/api`.
- Secrets refresh: see SECURITY.md → Rotation.
- Infra: `cd infra/terraform/environments/<stack> && terraform init && terraform plan -var-file=<stack>.tfvars`.
