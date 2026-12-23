## Summary

<!-- What does this PR change and why? Link the issue: Closes #123 -->

## Type of change

- [ ] Feature
- [ ] Bug fix
- [ ] Refactor / chore
- [ ] Infrastructure / CI
- [ ] Documentation

## Area

- [ ] `apps/api`
- [ ] `apps/web`
- [ ] `packages/*`
- [ ] `infra/*`
- [ ] `.github` / `tests/*`

## Checklist

- [ ] Follows `docs/ARCHITECTURE.md` and `docs/API_CONTRACT.md` (contract changes were agreed with the Lead)
- [ ] Unit tests added/updated; `npm run lint`, `npm run typecheck`, `npm test` pass locally
- [ ] Prisma migrations are backwards compatible (expand/contract) - old pods keep working during rollout and after an automatic rollback
- [ ] No secrets, credentials or personal data committed
- [ ] New env vars documented and added to k8s config / Terraform
- [ ] Cache invalidation considered for catalog writes (Redis cache-aside)
- [ ] Performance: no N+1 queries / unbounded lists; new hot endpoints covered by `tests/load` if relevant
- [ ] UI changes: accessible (labels, roles, keyboard), screenshots below

## Screenshots / recordings

<!-- UI changes only -->

## Deployment notes

<!-- Migrations, feature flags, config changes, manual steps, rollback considerations -->
