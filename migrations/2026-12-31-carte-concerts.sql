-- Totaux anonymes des réponses à la carte « Des concerts près de chez vous ? ». Appliquée le 31/12/2026.
CREATE TABLE IF NOT EXISTS carte_concerts (jour TEXT NOT NULL, reponse TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (jour, reponse));
