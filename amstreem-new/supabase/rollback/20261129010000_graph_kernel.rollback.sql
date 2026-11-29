-- Manual rollback for 20261129010000_graph_kernel.sql.
-- Run only after exporting these new tables and confirming no dependent feature is live.
drop view if exists amstreem.entities_v;
drop function if exists amstreem.claims_as_of(timestamptz);
drop trigger if exists claims_guard_confirmed on amstreem.claims;
drop function if exists amstreem.guard_confirmed_claims();
drop table if exists amstreem.ledger;
drop table if exists amstreem.proposals;
drop table if exists amstreem.claims;
drop table if exists amstreem.edges;
drop table if exists amstreem.entities;
