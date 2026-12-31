-- Origine du lieu d'une visite : NULL = adresse IP, 'gps' = commune partagée via « Concerts autour de moi » (Agenda). Appliquée le 31/12/2026.
ALTER TABLE page_visits ADD COLUMN lieu_source TEXT;
