-- Antécédents du patient saisis à la consultation (champ libre, 15/12/2026).
ALTER TABLE "observation_medicale" ADD COLUMN IF NOT EXISTS "antecedents" TEXT;
