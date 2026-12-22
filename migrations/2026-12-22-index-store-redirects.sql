-- Statistiques de l'ancienne adresse de la boutique : lecture limitée à la période demandée (avant : table entière).
CREATE INDEX IF NOT EXISTS idx_store_redirects_date ON store_redirects(visited_at, is_bot);
