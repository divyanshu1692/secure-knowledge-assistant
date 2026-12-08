-- Every team may read documents owned by the general team (company-wide policies).
INSERT INTO team_document_access (team_id, document_team_id)
SELECT reader.id, owner.id
FROM teams AS reader
CROSS JOIN teams AS owner
WHERE owner.slug = 'general'
  AND reader.slug <> 'general'
ON CONFLICT DO NOTHING;