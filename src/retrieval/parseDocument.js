const FRONTMATTER_PATTERN = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

export function parseFrontmatter(raw) {
  const match = raw.match(FRONTMATTER_PATTERN);
  if (!match) {
    return { meta: {}, body: raw.trim() };
  }

  const meta = {};
  for (const line of match[1].split("\n")) {
    const separator = line.indexOf(":");
    if (separator === -1) {
      continue;
    }
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (key) {
      meta[key] = value;
    }
  }

  return {
    meta,
    body: raw.slice(match[0].length).trim()
  };
}

export function resolveDocumentTeamSlug(meta, sourcePath) {
  const fromMeta = meta.team?.toLowerCase();
  if (fromMeta === "all" || fromMeta === "general") {
    return "general";
  }
  if (fromMeta && ["hr", "finance", "engineering", "general"].includes(fromMeta)) {
    return fromMeta;
  }

  const folderMatch = sourcePath.match(/documents\/([^/]+)\//);
  if (folderMatch && folderMatch[1] !== "general") {
    return folderMatch[1];
  }

  return "general";
}

function slugifyHeading(heading) {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "section";
}

export function splitSections(body) {
  const lines = body.split(/\r?\n/);
  const sections = [];
  let current = null;
  let ordinal = 0;

  const flush = () => {
    if (!current) {
      return;
    }
    const content = current.lines.join("\n").trim();
    if (content) {
      sections.push({
        sectionKey: current.sectionKey,
        heading: current.heading,
        content,
        ordinal: ordinal++
      });
    }
    current = null;
  };

  for (const line of lines) {
    const level2 = line.match(/^##\s+(.+?)\s*$/);
    if (level2) {
      flush();
      const heading = level2[1].trim();
      current = {
        heading,
        sectionKey: slugifyHeading(heading),
        lines: [line]
      };
      continue;
    }

    if (current) {
      current.lines.push(line);
    }
  }

  flush();

  if (sections.length === 0 && body.trim()) {
    sections.push({
      sectionKey: "document",
      heading: null,
      content: body.trim(),
      ordinal: 0
    });
  }

  const keys = new Set();
  return sections.map((section) => {
    let key = section.sectionKey;
    let duplicate = 1;
    while (keys.has(key)) {
      duplicate += 1;
      key = `${section.sectionKey}-${duplicate}`;
    }
    keys.add(key);
    return { ...section, sectionKey: key };
  });
}

export function parseMarkdownDocument(raw, sourcePath) {
  const { meta, body } = parseFrontmatter(raw);
  const teamSlug = resolveDocumentTeamSlug(meta, sourcePath);
  const title =
    meta.title ||
    body.match(/^#\s+(.+?)\s*$/m)?.[1]?.trim() ||
    sourcePath.split("/").pop();

  return {
    meta,
    teamSlug,
    title,
    version: meta.version ?? null,
    documentDate: meta.date ?? null,
    sections: splitSections(body)
  };
}