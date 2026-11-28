-- The API tells the operator when a request finds the database unreachable
-- (PLAN-observability.md, Phase 0b): one alert kind. Nothing here changes a row.

-- AlterEnum
ALTER TYPE "SysadminAlertKind" ADD VALUE 'DATABASE_UNREACHABLE';
