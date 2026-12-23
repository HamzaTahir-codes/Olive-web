-- Runs once, on first initialisation of the postgres data volume.
-- Migrations should ALSO declare these (CREATE EXTENSION IF NOT EXISTS) so that
-- RDS / fresh databases get them too; this file just guarantees local parity.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
CREATE EXTENSION IF NOT EXISTS unaccent;
