import { ReleaseError } from './release-error.mjs';

/** Columns the app uses, with the Microsoft Graph facet each one must have. */
const EXPECTED = {
  Title: 'text',
  Description: 'text',
  Status: 'choice',
  Priority: 'choice',
  AssignedTo: 'personOrGroup',
};

/**
 * Checks a SharePoint list against the columns the app needs.
 * @param {string} stage dev, test or prod.
 * @param {Array<{name: string} & Record<string, unknown>>} columns Graph column definitions.
 */
export function checkColumns(stage, columns) {
  const byName = new Map(columns.map((column) => [column.name, column]));
  const problems = Object.entries(EXPECTED)
    .filter(([name, facet]) => !byName.get(name)?.[facet])
    .map(([name, facet]) => ({ name, needs: facet, found: byName.has(name) }));
  if (problems.length > 0) {
    throw new ReleaseError('LIST_SCHEMA_MISMATCH', `The ${stage} Requests list does not match the app`, {
      stage,
      problems,
    });
  }
}
