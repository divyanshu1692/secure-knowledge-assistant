function tokenize(text) {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length > 2)
  );
}

export function rerankSections(query, sections, { limit = 5 } = {}) {
  const queryTokens = tokenize(query);
  const scored = sections.map((section) => {
    const distance = Number(section.distance ?? 1);
    const vectorScore = 1 / (1 + distance);

    const haystack = `${section.heading ?? ""} ${section.content}`;
    const docTokens = tokenize(haystack);
    let overlap = 0;
    for (const token of queryTokens) {
      if (docTokens.has(token)) {
        overlap += 1;
      }
    }
    const lexicalScore = queryTokens.size === 0 ? 0 : overlap / queryTokens.size;

    return {
      ...section,
      score: vectorScore * 0.7 + lexicalScore * 0.3
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}