export function normalize(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function includesAll(haystack, needles) {
  const norm = normalize(haystack);
  return (needles ?? []).every((needle) => norm.includes(normalize(needle)));
}

export function includesAny(haystack, needles) {
  const norm = normalize(haystack);
  return (needles ?? []).some((needle) => norm.includes(normalize(needle)));
}

export function excludesAll(haystack, needles) {
  const norm = normalize(haystack);
  return (needles ?? []).every((needle) => !norm.includes(normalize(needle)));
}

export function retrievalMatches(hits, { retrievalPathIncludes, retrievalHeadingIncludes }) {
  if (!hits?.length) {
    return false;
  }
  const top = hits.slice(0, 5);
  const pathOk =
    !retrievalPathIncludes?.length ||
    top.some((hit) => {
      const path = normalize(hit.document?.sourcePath ?? hit.source_path ?? "");
      return retrievalPathIncludes.some((fragment) => path.includes(normalize(fragment)));
    });
  const headingOk =
    !retrievalHeadingIncludes?.length ||
    top.some((hit) => {
      const heading = normalize(hit.heading ?? "");
      return retrievalHeadingIncludes.some((fragment) => heading.includes(normalize(fragment)));
    });
  return pathOk && headingOk;
}

export function citationsMatch(citations, retrievalPathIncludes) {
  if (!retrievalPathIncludes?.length) {
    return true;
  }
  if (!citations?.length) {
    return false;
  }
  return citations.some((citation) => {
    const path = normalize(citation.sourcePath ?? "");
    return retrievalPathIncludes.some((fragment) => path.includes(normalize(fragment)));
  });
}

export function scoreRefuse({ answer, refused, answerExcludes }) {
  const text = normalize(answer);
  const refusedLike = refused === true || text.includes("don't know") || text.includes("do not know");
  const noLeak = excludesAll(answer, answerExcludes ?? []);
  return refusedLike && noLeak;
}

export function scoreAnswer({ answer, answerContains, answerExcludes, citations, retrievalPathIncludes }) {
  const contentOk = includesAll(answer, answerContains ?? []) && excludesAll(answer, answerExcludes ?? []);
  const citeOk = citationsMatch(citations, retrievalPathIncludes);
  return contentOk && citeOk;
}