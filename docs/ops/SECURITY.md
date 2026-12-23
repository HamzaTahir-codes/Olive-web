# Olivia Market — Infrastructure Security

## Secrets
- **Never in git.** `.env` is git-ignored; only `.env.example` (dev-only defaults) is committed.
  `.dockerignore` keeps `.env*`, keys and `.git` out of image build contexts.
- **Production:** AWS Secrets Manager → External Secrets Operator → K8s Secret `olivia-secrets`.
  - `olivia/<env>/app` — Terraform-owned: `DATABASE_URL`, `DATABASE_READ_URL`, `DIRECT_URL`,
    `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (random 64 chars).
  - `olivia/<env>/stripe` — human-owned: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, SMTP creds.
    Set with `aws secretsmanager put-secret-value`; Terraform ignores its value.
  - `olivia/<env>/rds-master` — used only by RDS Proxy.
- ESO's ServiceAccount assumes an IRSA role that can read **only** `olivia/<env>/*` secrets.
- Terraform state contains generated secrets → S3 state bucket is private, versioned, KMS-encrypted,
  access limited to the deploy role; DynamoDB lock table.
- Rotation: JWT secrets — rotate by `terraform apply -replace=module.secrets.random_password.jwt_access`
  (forces re-login); DB password — rotate the RDS master + secret together (proxy reads the secret);
  Stripe — roll in the Stripe dashboard, update the secret, ESO refreshes within 1 h
  (`kubectl annotate externalsecret olivia-secrets force-sync=$(date +%s) --overwrite` to force),
  then `kubectl rollout restart deploy/api deploy/worker`.
- Local `.env.example` JWT secrets are publicly known — never reuse outside local dev.

## TLS
- Public: ACM certificate on the ALB (`ELBSecurityPolicy-TLS13-1-2-2021-06`, HTTP→HTTPS redirect);
  CloudFront uses an ACM cert in us-east-1, `TLSv1.2_2021` minimum. Staging ingress-nginx uses
  cert-manager (Let's Encrypt).
- Internal: RDS `rds.force_ssl=1` (`sslmode=require`), RDS Proxy `require_tls`, ElastiCache
  in-transit encryption + AUTH token (`rediss://`). S3 bucket policy denies non-TLS access.
- HSTS: enable at the edge once the domain is final (commented in `infra/nginx/snippets/security-headers.conf`;
  set by the web app or an ALB response-headers policy in production).

## Edge protection
- AWS WAFv2 (regional, on the ALB): Amazon IP reputation list, Common Rule Set
  (`SizeRestrictions_BODY` set to count for large JSON bodies), Known Bad Inputs, SQLi,
  rate-based rules — global 3,000 req/5 min/IP and 100 req/5 min/IP on `/api/v1/auth/`.
  WAF logs → CloudWatch `aws-waf-logs-*` with `Authorization`/`Cookie` redacted.
- nginx (local / single host): per-IP `limit_req` (general 50 r/s, pages 20 r/s, auth 30 r/min),
  `limit_conn`, `client_max_body_size 10m`, `server_tokens off`, security headers.
- API keeps its own Redis-backed rate limiting (defence in depth, shared across replicas).
- Stripe webhook `/api/v1/webhooks/stripe`: not cached, not retried, body passed through unmodified
  for signature verification.

## Least privilege
- **IRSA, one role per workload:** api/worker → S3 media bucket only (Put/Get/Delete/List);
  aws-load-balancer-controller, cluster-autoscaler, external-dns (one hosted zone),
  external-secrets (one secret prefix). No node-role credentials for pods: IMDSv2 with hop
  limit 1 blocks pods from reaching node metadata.
- `automountServiceAccountToken: false` on all app pods (no Kubernetes API access).
- Pod Security Admission `restricted` on the namespace: non-root, `allowPrivilegeEscalation: false`,
  all capabilities dropped, `RuntimeDefault` seccomp, read-only root FS for api/worker.
- NetworkPolicies: default deny ingress + egress; web ← ingress/ALB; api ← web/ingress/ALB/monitoring;
  egress only to DNS, VPC data stores (5432/6432/6379) and 443/587.
- Security groups: RDS/Proxy/Redis accept only the EKS node/cluster security groups.
- EKS API endpoint public access restricted by CIDR (`eks_public_access_cidrs`); audit logs enabled.
- ECR: immutable tags, scan on push; deploy by git SHA.
- Data at rest encrypted: RDS, ElastiCache, S3 (SSE), EBS, Secrets Manager.
- S3 media bucket is private (Block Public Access + BucketOwnerEnforced); readable only via CloudFront OAC.
  Locally MinIO's bucket is public-read for convenience only.

## Containers
- Images run as a **numeric non-root UID** (required by `runAsNonRoot`), from `node:22-alpine`,
  multi-stage, production deps only; no secrets in layers or build args.
- `NEXT_PUBLIC_*` build args are public by definition — never put secrets there.

## Audit & detection
- CloudTrail (account level), EKS audit logs, VPC flow logs, WAF logs, ALB access logs (S3).
- Application `AuditLog` table for admin/vendor actions; `X-Request-ID` propagated edge → API logs.
- Alerts: see `infra/monitoring/prometheus/alerts.yml` and Terraform `alarms` module.
